import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DeepPartial, EntityManager, Repository } from 'typeorm';
import { withoutNulls } from '../common/db';
import { normalisePhone } from '../common/phone';
import { ActivityService, diff } from '../modules/activity/activity.service';
import { AuthUser } from '../modules/access/auth-user';
import { ownedBy, OwnershipService } from '../modules/access/ownership';
import { assertInScope, inScope, scopeWhere } from '../modules/access/scope';
import { moveOpenWork } from '../modules/leads/open-work';
import { User } from '../modules/users/user.entity';
import { Customer } from './customer.entity';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';

@Injectable()
export class CustomersService {
  constructor(
    @InjectRepository(Customer) private readonly repo: Repository<Customer>,
    private readonly ownership: OwnershipService,
    private readonly activity: ActivityService,
  ) {}

  // Customers inside the user's customers.read scope.
  findAll(user: AuthUser) {
    return this.repo.find({ where: scopeWhere<Customer>(user, 'customers.read'), order: { createdAt: 'DESC' } });
  }

  // Loads a customer the user can see, then checks the scope of the action they want.
  async findOne(user: AuthUser, id: string, permission = 'customers.read') {
    const [customer] = await this.repo.find({ where: scopeWhere<Customer>(user, 'customers.read').map((w) => ({ ...w, id })) });
    if (!customer) throw new NotFoundException({ code: 'CUSTOMER_NOT_FOUND', message: `Customer ${id} not found` });
    if (permission !== 'customers.read') assertInScope(user, permission, customer as unknown as Record<string, unknown>);
    return customer;
  }

  async create(user: AuthUser, dto: CreateCustomerDto) {
    return this.repo.manager.transaction((m) => this.add(m, user, user, dto));
  }

  // Adds a customer inside a bigger step, such as adding a lead, for whoever will own it.
  async add(m: EntityManager, user: AuthUser, owner: User | AuthUser, dto: CreateCustomerDto) {
    const phone = normalisePhone(dto.phone);
    // Two people adding the same number at the same moment wait for each other here.
    if (phone) await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`phone:${user.companyId}:${phone}`]);
    await this.assertEmailFree(user.companyId, dto.email, m);
    await this.assertPhoneFree(user, phone, m);
    const customer = await m.getRepository(Customer).save(m.getRepository(Customer).create({ ...dto, phone, ...ownedBy(owner) } as DeepPartial<Customer>));
    await this.activity.log(user, { action: 'customer.created', entityType: 'customer', entityId: customer.id, summary: `Added customer ${customer.fullName}` }, m);
    return customer;
  }

  async update(user: AuthUser, id: string, dto: UpdateCustomerDto) {
    const customer = await this.findOne(user, id, 'customers.update');
    const next = withoutNulls({ ...dto, ...(dto.phone !== undefined ? { phone: normalisePhone(dto.phone) } : {}) }, ['fullName', 'type']) as Partial<Customer>;
    if (next.email && next.email !== customer.email) await this.assertEmailFree(user.companyId, next.email);
    if (next.phone && next.phone !== customer.phone) await this.assertPhoneFree(user, next.phone);
    const changes = diff(customer, next);
    const saved = await this.repo.save(this.repo.merge(customer, next as DeepPartial<Customer>));
    await this.activity.log(user, { action: 'customer.updated', entityType: 'customer', entityId: id, summary: `Updated customer ${saved.fullName}`, changes });
    return saved;
  }

  // The customer's open leads, follow-ups and booked visits go along to the new owner.
  async assign(user: AuthUser, id: string, userId: string) {
    const customer = await this.findOne(user, id, 'customers.assign');
    const target = await this.ownership.assignee(user, 'customers.assign', userId);
    const before = customer.ownerUserId;
    return this.repo.manager.transaction(async (m) => {
      if (before !== target.id) await moveOpenWork(m, user.companyId, before, target, { customerId: id });
      const saved = await m.getRepository(Customer).save(this.repo.merge(customer, ownedBy(target)));
      await this.activity.log(user, {
        action: 'customer.assigned',
        entityType: 'customer',
        entityId: id,
        summary: `Assigned customer ${customer.fullName} to ${target.fullName}`,
        changes: { ownerUserId: { from: before, to: target.id } },
      }, m);
      return saved;
    });
  }

  // The company's customer with this phone number, whoever owns it.
  findByPhone(companyId: string, phone: string | null | undefined, m: EntityManager = this.repo.manager) {
    const key = normalisePhone(phone);
    return key ? m.getRepository(Customer).findOne({ where: { companyId, phone: key }, order: { createdAt: 'ASC' } }) : Promise.resolve(null);
  }

  canSee(user: AuthUser, customer: Customer) {
    return inScope(user, 'customers.read', customer as unknown as Record<string, unknown>);
  }

  takenByOther() {
    return new ConflictException({ code: 'CUSTOMER_WITH_SOMEONE_ELSE', message: 'Another salesperson already has this customer. Ask your manager who should work with them.' });
  }

  async remove(user: AuthUser, id: string) {
    const customer = await this.findOne(user, id, 'customers.delete');
    const [history] = await this.repo.query(
      `SELECT (SELECT COUNT(*) FROM leads WHERE customer_id = $1)::int AS leads, (SELECT COUNT(*) FROM visits WHERE customer_id = $1)::int AS visits, (SELECT COUNT(*) FROM follow_ups WHERE customer_id = $1)::int AS "followUps"`,
      [id],
    );
    if (history.leads || history.visits || history.followUps) {
      throw new ConflictException({ code: 'CUSTOMER_HAS_HISTORY', message: `${customer.fullName} has leads, visits or follow-ups, so the record stays`, details: history });
    }
    await this.repo.remove(customer);
    await this.activity.log(user, { action: 'customer.deleted', entityType: 'customer', entityId: id, summary: `Deleted customer ${customer.fullName}` });
  }

  private async assertEmailFree(companyId: string, email?: string, m: EntityManager = this.repo.manager) {
    if (email && (await m.getRepository(Customer).existsBy({ companyId, email }))) {
      throw new ConflictException({ code: 'CUSTOMER_EMAIL_TAKEN', message: 'Another customer already has this email' });
    }
  }

  private async assertPhoneFree(user: AuthUser, phone: string | null, m: EntityManager = this.repo.manager) {
    const existing = await this.findByPhone(user.companyId, phone, m);
    if (!existing) return;
    if (!this.canSee(user, existing)) throw this.takenByOther();
    throw new ConflictException({ code: 'CUSTOMER_PHONE_TAKEN', message: `${existing.fullName} already has this phone number`, details: { customerId: existing.id } });
  }
}
