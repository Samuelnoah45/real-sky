import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DeepPartial, Repository } from 'typeorm';
import { ActivityService, diff } from '../modules/activity/activity.service';
import { AuthUser } from '../modules/access/auth-user';
import { ownedBy, OwnershipService } from '../modules/access/ownership';
import { assertInScope, scopeWhere } from '../modules/access/scope';
import { CreatePropertyDto } from './dto/create-property.dto';
import { UpdatePropertyDto } from './dto/update-property.dto';
import { Property } from './property.entity';

// A property's owner is the agent assigned to sell or let it.
@Injectable()
export class PropertiesService {
  constructor(
    @InjectRepository(Property) private readonly repo: Repository<Property>,
    private readonly ownership: OwnershipService,
    private readonly activity: ActivityService,
  ) {}

  findAll(user: AuthUser) {
    return this.repo.find({ where: scopeWhere<Property>(user, 'properties.read'), order: { createdAt: 'DESC' } });
  }

  async findOne(user: AuthUser, id: string, permission = 'properties.read') {
    const [property] = await this.repo.find({ where: scopeWhere<Property>(user, 'properties.read').map((w) => ({ ...w, id })) });
    if (!property) throw new NotFoundException({ code: 'PROPERTY_NOT_FOUND', message: `Property ${id} not found` });
    if (permission !== 'properties.read') assertInScope(user, permission, property as unknown as Record<string, unknown>);
    return property;
  }

  async create(user: AuthUser, dto: CreatePropertyDto) {
    const property = await this.repo.save(this.repo.create({ ...dto, ...ownedBy(user) } as DeepPartial<Property>));
    await this.activity.log(user, { action: 'property.created', entityType: 'property', entityId: property.id, summary: `Added property ${property.title}` });
    return property;
  }

  async update(user: AuthUser, id: string, dto: UpdatePropertyDto) {
    const property = await this.findOne(user, id, 'properties.update');
    const changes = diff(property, dto as Partial<Property>);
    const saved = await this.repo.save(this.repo.merge(property, dto as DeepPartial<Property>));
    await this.activity.log(user, { action: 'property.updated', entityType: 'property', entityId: id, summary: `Updated property ${saved.title}`, changes });
    return saved;
  }

  async assign(user: AuthUser, id: string, userId: string) {
    const property = await this.findOne(user, id, 'properties.assign');
    const target = await this.ownership.assignee(user, 'properties.assign', userId);
    const before = property.ownerUserId;
    const saved = await this.repo.save(this.repo.merge(property, ownedBy(target)));
    await this.activity.log(user, {
      action: 'property.assigned',
      entityType: 'property',
      entityId: id,
      summary: `Assigned property ${property.title} to ${target.fullName}`,
      changes: { ownerUserId: { from: before, to: target.id } },
    });
    return saved;
  }

  async remove(user: AuthUser, id: string) {
    const property = await this.findOne(user, id, 'properties.delete');
    await this.repo.remove(property);
    await this.activity.log(user, { action: 'property.deleted', entityType: 'property', entityId: id, summary: `Deleted property ${property.title}` });
  }
}
