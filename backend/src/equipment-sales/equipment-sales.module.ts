import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CustomersModule } from '../customers/customers.module';
import { PropertiesModule } from '../properties/properties.module';
import { EquipmentSale } from './equipment-sale.entity';
import { EquipmentSalesController } from './equipment-sales.controller';
import { EquipmentSalesService } from './equipment-sales.service';

@Module({
  imports: [TypeOrmModule.forFeature([EquipmentSale]), CustomersModule, PropertiesModule],
  controllers: [EquipmentSalesController],
  providers: [EquipmentSalesService],
})
export class EquipmentSalesModule {}
