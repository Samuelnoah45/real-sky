import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DeepPartial, Repository } from 'typeorm';
import { CreatePropertyDto } from './dto/create-property.dto';
import { UpdatePropertyDto } from './dto/update-property.dto';
import { Property } from './property.entity';

@Injectable()
export class PropertiesService {
  constructor(@InjectRepository(Property) private readonly repo: Repository<Property>) {}

  findAll() {
    return this.repo.find({ order: { createdAt: 'DESC' } });
  }

  async findOne(id: string) {
    const property = await this.repo.findOneBy({ id });
    if (!property) throw new NotFoundException(`Property ${id} not found`);
    return property;
  }

  create(dto: CreatePropertyDto) {
    return this.repo.save(this.repo.create(dto as DeepPartial<Property>));
  }

  async update(id: string, dto: UpdatePropertyDto) {
    const property = await this.findOne(id);
    return this.repo.save(this.repo.merge(property, dto as DeepPartial<Property>));
  }

  async remove(id: string) {
    await this.repo.remove(await this.findOne(id));
  }
}
