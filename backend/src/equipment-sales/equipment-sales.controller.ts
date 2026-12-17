import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { AuthUser } from '../modules/access/auth-user';
import { CurrentUser, RequirePermission } from '../modules/access/decorators';
import { CreateEquipmentSaleDto } from './dto/create-equipment-sale.dto';
import { UpdateEquipmentSaleDto } from './dto/update-equipment-sale.dto';
import { EquipmentSalesService } from './equipment-sales.service';

@Controller('equipment-sales')
export class EquipmentSalesController {
  constructor(private readonly service: EquipmentSalesService) {}

  @Get()
  @RequirePermission('equipment_sales.read')
  findAll(@CurrentUser() user: AuthUser) {
    return this.service.findAll(user);
  }

  @Get(':id')
  @RequirePermission('equipment_sales.read')
  findOne(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.findOne(user, id);
  }

  @Post()
  @RequirePermission('equipment_sales.create')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateEquipmentSaleDto) {
    return this.service.create(user, dto);
  }

  @Patch(':id')
  @RequirePermission('equipment_sales.update')
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateEquipmentSaleDto) {
    return this.service.update(user, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('equipment_sales.delete')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.remove(user, id);
  }
}
