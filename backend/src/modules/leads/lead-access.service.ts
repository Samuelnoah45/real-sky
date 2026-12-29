import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CustomersService } from '../../customers/customers.service';
import { AuthUser } from '../access/auth-user';
import { assertInScope, scopeWhere } from '../access/scope';
import { Lead } from './lead.entity';

// Loads leads the user may see. Shared by leads, follow-ups and visits.
@Injectable()
export class LeadAccessService {
  constructor(
    @InjectRepository(Lead) private readonly leads: Repository<Lead>,
    private readonly customers: CustomersService,
  ) {}

  async lead(user: AuthUser, id: string, permission = 'leads.read') {
    const lead = await this.leads.findOne({
      where: scopeWhere<Lead>(user, 'leads.read').map((w) => ({ ...w, id })),
      relations: { customer: true, site: true, building: true, unit: true },
    });
    if (!lead) throw new NotFoundException({ code: 'LEAD_NOT_FOUND', message: 'Lead not found' });
    if (permission !== 'leads.read') assertInScope(user, permission, lead as unknown as Record<string, unknown>);
    return lead;
  }

  // Who a follow-up or visit is for: a lead (which brings its customer) or a customer alone.
  async subject(user: AuthUser, dto: { leadId?: string; customerId?: string }) {
    if (dto.leadId) {
      const lead = await this.lead(user, dto.leadId);
      if (dto.customerId && dto.customerId !== lead.customerId) {
        throw new BadRequestException({ code: 'CUSTOMER_MISMATCH', message: 'That lead belongs to another customer' });
      }
      return { lead, customer: lead.customer };
    }
    if (dto.customerId) return { lead: null, customer: await this.customers.findOne(user, dto.customerId) };
    throw new BadRequestException({ code: 'CUSTOMER_REQUIRED', message: 'Pick a customer or a lead' });
  }
}
