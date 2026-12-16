import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DeepPartial, Repository } from 'typeorm';
import { CustomersService } from '../customers/customers.service';
import { PropertiesService } from '../properties/properties.service';
import { CreateEquipmentSaleDto } from './dto/create-equipment-sale.dto';
import { UpdateEquipmentSaleDto } from './dto/update-equipment-sale.dto';
import { EquipmentSale } from './equipment-sale.entity';

@Injectable()
export class EquipmentSalesService {
  constructor(
    @InjectRepository(EquipmentSale) private readonly repo: Repository<EquipmentSale>,
    private readonly customers: CustomersService,
    private readonly properties: PropertiesService,
  ) {}

  findAll() {
    return this.repo.find({ order: { saleDate: 'DESC', createdAt: 'DESC' } });
  }

  async findOne(id: string) {
    const sale = await this.repo.findOneBy({ id });
    if (!sale) throw new NotFoundException(`Equipment sale ${id} not found`);
    return sale;
  }

  async create(dto: CreateEquipmentSaleDto) {
    await this.checkLinks(dto);
    const saved = await this.repo.save(this.repo.create(dto as DeepPartial<EquipmentSale>));
    return this.findOne(saved.id);
  }

  async update(id: string, dto: UpdateEquipmentSaleDto) {
    const sale = await this.findOne(id);
    await this.checkLinks(dto);
    await this.repo.save(this.repo.merge(sale, dto as DeepPartial<EquipmentSale>));
    return this.findOne(id);
  }

  async remove(id: string) {
    await this.repo.remove(await this.findOne(id));
  }

  // Throws a 404 when a linked customer or property doesn't exist.
  private async checkLinks(dto: { customerId?: string; propertyId?: string }) {
    if (dto.customerId) await this.customers.findOne(dto.customerId);
    if (dto.propertyId) await this.properties.findOne(dto.propertyId);
  }
}
