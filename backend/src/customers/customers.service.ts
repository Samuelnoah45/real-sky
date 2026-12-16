import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DeepPartial, Repository } from 'typeorm';
import { Customer } from './customer.entity';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';

@Injectable()
export class CustomersService {
  constructor(@InjectRepository(Customer) private readonly repo: Repository<Customer>) {}

  findAll() {
    return this.repo.find({ order: { createdAt: 'DESC' } });
  }

  async findOne(id: string) {
    const customer = await this.repo.findOneBy({ id });
    if (!customer) throw new NotFoundException(`Customer ${id} not found`);
    return customer;
  }

  create(dto: CreateCustomerDto) {
    return this.repo.save(this.repo.create(dto as DeepPartial<Customer>));
  }

  async update(id: string, dto: UpdateCustomerDto) {
    const customer = await this.findOne(id);
    return this.repo.save(this.repo.merge(customer, dto as DeepPartial<Customer>));
  }

  async remove(id: string) {
    await this.repo.remove(await this.findOne(id));
  }
}
