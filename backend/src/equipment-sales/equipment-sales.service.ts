import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DeepPartial, Repository } from 'typeorm';
import { CustomersService } from '../customers/customers.service';
import { ActivityService, diff } from '../modules/activity/activity.service';
import { AuthUser } from '../modules/access/auth-user';
import { ownedBy } from '../modules/access/ownership';
import { assertInScope, scopeWhere } from '../modules/access/scope';
import { PropertiesService } from '../properties/properties.service';
import { CreateEquipmentSaleDto } from './dto/create-equipment-sale.dto';
import { UpdateEquipmentSaleDto } from './dto/update-equipment-sale.dto';
import { EquipmentSale } from './equipment-sale.entity';

// A sale's owner is the user who made it.
@Injectable()
export class EquipmentSalesService {
  constructor(
    @InjectRepository(EquipmentSale) private readonly repo: Repository<EquipmentSale>,
    private readonly customers: CustomersService,
    private readonly properties: PropertiesService,
    private readonly activity: ActivityService,
  ) {}

  findAll(user: AuthUser) {
    return this.repo.find({ where: scopeWhere<EquipmentSale>(user, 'equipment_sales.read'), order: { saleDate: 'DESC', createdAt: 'DESC' } });
  }

  async findOne(user: AuthUser, id: string, permission = 'equipment_sales.read') {
    const [sale] = await this.repo.find({ where: scopeWhere<EquipmentSale>(user, 'equipment_sales.read').map((w) => ({ ...w, id })) });
    if (!sale) throw new NotFoundException({ code: 'EQUIPMENT_SALE_NOT_FOUND', message: `Equipment sale ${id} not found` });
    if (permission !== 'equipment_sales.read') assertInScope(user, permission, sale as unknown as Record<string, unknown>);
    return sale;
  }

  async create(user: AuthUser, dto: CreateEquipmentSaleDto) {
    await this.checkLinks(user, dto);
    const saved = await this.repo.save(this.repo.create({ ...dto, ...ownedBy(user) } as DeepPartial<EquipmentSale>));
    await this.activity.log(user, { action: 'equipment_sale.created', entityType: 'equipment_sale', entityId: saved.id, summary: `Recorded sale of ${saved.quantity} × ${saved.itemName}` });
    return this.findOne(user, saved.id);
  }

  async update(user: AuthUser, id: string, dto: UpdateEquipmentSaleDto) {
    const sale = await this.findOne(user, id, 'equipment_sales.update');
    await this.checkLinks(user, dto);
    const changes = diff(sale, dto as Partial<EquipmentSale>);
    await this.repo.save(this.repo.merge(sale, dto as DeepPartial<EquipmentSale>));
    await this.activity.log(user, { action: 'equipment_sale.updated', entityType: 'equipment_sale', entityId: id, summary: `Updated sale of ${sale.itemName}`, changes });
    return this.findOne(user, id);
  }

  async remove(user: AuthUser, id: string) {
    const sale = await this.findOne(user, id, 'equipment_sales.delete');
    await this.repo.remove(sale);
    await this.activity.log(user, { action: 'equipment_sale.deleted', entityType: 'equipment_sale', entityId: id, summary: `Deleted sale of ${sale.itemName}` });
  }

  // A linked customer or property must exist and be visible to the user (404 otherwise).
  private async checkLinks(user: AuthUser, dto: { customerId?: string; propertyId?: string }) {
    if (dto.customerId) await this.customers.findOne(user, dto.customerId);
    if (dto.propertyId) await this.properties.findOne(user, dto.propertyId);
  }
}
