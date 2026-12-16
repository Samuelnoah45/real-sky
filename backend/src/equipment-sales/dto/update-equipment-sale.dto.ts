import { PartialType } from '@nestjs/mapped-types';
import { CreateEquipmentSaleDto } from './create-equipment-sale.dto';

export class UpdateEquipmentSaleDto extends PartialType(CreateEquipmentSaleDto) {}
