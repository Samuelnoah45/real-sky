import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DeepPartial, Repository } from 'typeorm';
import { ActivityService, diff } from '../modules/activity/activity.service';
import { AuthUser } from '../modules/access/auth-user';
import { ownedBy, OwnershipService } from '../modules/access/ownership';
import { assertInScope, scopeWhere } from '../modules/access/scope';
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
    await this.assertEmailFree(user.companyId, dto.email);
    const customer = await this.repo.save(this.repo.create({ ...dto, ...ownedBy(user) } as DeepPartial<Customer>));
    await this.activity.log(user, { action: 'customer.created', entityType: 'customer', entityId: customer.id, summary: `Added customer ${customer.fullName}` });
    return customer;
  }

  async update(user: AuthUser, id: string, dto: UpdateCustomerDto) {
    const customer = await this.findOne(user, id, 'customers.update');
    if (dto.email && dto.email !== customer.email) await this.assertEmailFree(user.companyId, dto.email);
    const changes = diff(customer, dto as Partial<Customer>);
    const saved = await this.repo.save(this.repo.merge(customer, dto as DeepPartial<Customer>));
    await this.activity.log(user, { action: 'customer.updated', entityType: 'customer', entityId: id, summary: `Updated customer ${saved.fullName}`, changes });
    return saved;
  }

  async assign(user: AuthUser, id: string, userId: string) {
    const customer = await this.findOne(user, id, 'customers.assign');
    const target = await this.ownership.assignee(user, 'customers.assign', userId);
    const before = customer.ownerUserId;
    const saved = await this.repo.save(this.repo.merge(customer, ownedBy(target)));
    await this.activity.log(user, {
      action: 'customer.assigned',
      entityType: 'customer',
      entityId: id,
      summary: `Assigned customer ${customer.fullName} to ${target.fullName}`,
      changes: { ownerUserId: { from: before, to: target.id } },
    });
    return saved;
  }

  async remove(user: AuthUser, id: string) {
    const customer = await this.findOne(user, id, 'customers.delete');
    await this.repo.remove(customer);
    await this.activity.log(user, { action: 'customer.deleted', entityType: 'customer', entityId: id, summary: `Deleted customer ${customer.fullName}` });
  }

  private async assertEmailFree(companyId: string, email?: string) {
    if (email && (await this.repo.existsBy({ companyId, email }))) {
      throw new ConflictException({ code: 'CUSTOMER_EMAIL_TAKEN', message: 'Another customer already has this email' });
    }
  }
}
