import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { CreateEquipmentSaleDto } from './dto/create-equipment-sale.dto';
import { UpdateEquipmentSaleDto } from './dto/update-equipment-sale.dto';
import { EquipmentSalesService } from './equipment-sales.service';

@Controller('equipment-sales')
export class EquipmentSalesController {
  constructor(private readonly service: EquipmentSalesService) {}

  @Get()
  findAll() {
    return this.service.findAll();
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.findOne(id);
  }

  @Post()
  create(@Body() dto: CreateEquipmentSaleDto) {
    return this.service.create(dto);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateEquipmentSaleDto) {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.remove(id);
  }
}
