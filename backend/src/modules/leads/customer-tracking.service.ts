import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { withNames } from '../../common/db';
import { PageQueryDto } from '../../common/pagination';
import { CustomersService } from '../../customers/customers.service';
import { AuthUser } from '../access/auth-user';
import { FollowUp, FollowUpStatus } from './follow-up.entity';
import { FollowUpsService } from './follow-ups.service';
import { HistoryService } from './history.service';
import { Lead } from './lead.entity';
import { LeadsService } from './leads.service';
import { Visit } from './visit.entity';
import { VisitsService } from './visits.service';

// Everything about one customer. Seeing the customer is enough to see their whole story,
// including what a colleague did with them before a hand-over.
@Injectable()
export class CustomerTrackingService {
  constructor(
    @InjectRepository(Lead) private readonly leadRows: Repository<Lead>,
    @InjectRepository(FollowUp) private readonly followUpRows: Repository<FollowUp>,
    @InjectRepository(Visit) private readonly visitRows: Repository<Visit>,
    private readonly customers: CustomersService,
    private readonly leads: LeadsService,
    private readonly followUps: FollowUpsService,
    private readonly visits: VisitsService,
    private readonly history: HistoryService,
  ) {}

  async overview(user: AuthUser, id: string) {
    const customer = await this.customers.findOne(user, id);
    const [leads, followUps, visits, [named]] = await Promise.all([
      this.leadRows.find({ where: { customerId: id }, relations: { customer: true, site: true, building: true, unit: true }, order: { closedAt: { direction: 'DESC', nulls: 'FIRST' }, createdAt: 'DESC' } }),
      this.followUpRows.find({ where: { customerId: id, status: FollowUpStatus.Open }, relations: { customer: true, lead: true }, order: { dueAt: 'ASC' } }),
      this.visitRows.find({ where: { customerId: id }, relations: { customer: true, lead: true, site: true, building: true, unit: true }, order: { scheduledAt: 'DESC' } }),
      withNames(this.leadRows.manager, [customer], { ownerUserId: 'ownerName' }),
    ]);
    return { customer: named, leads: await this.leads.views(user, leads), followUps: await this.followUps.views(followUps), visits: await this.visits.views(visits) };
  }

  async timeline(user: AuthUser, id: string, query: PageQueryDto) {
    await this.customers.findOne(user, id);
    return this.history.page({ companyId: user.companyId, customerId: id }, query);
  }

  // The same for one lead, for people who can see the lead but not the customer record.
  async leadPlan(user: AuthUser, leadId: string) {
    const lead = await this.leads.view(user, leadId);
    const [followUps, visits] = await Promise.all([
      this.followUpRows.find({ where: { leadId }, relations: { customer: true, lead: true }, order: { status: 'ASC', dueAt: 'ASC' } }),
      this.visitRows.find({ where: { leadId }, relations: { customer: true, lead: true, site: true, building: true, unit: true }, order: { scheduledAt: 'DESC' } }),
    ]);
    return { ...lead, followUps: await this.followUps.views(followUps), visits: await this.visits.views(visits) };
  }

  async leadTimeline(user: AuthUser, leadId: string, query: PageQueryDto) {
    await this.leads.view(user, leadId);
    return this.history.page({ companyId: user.companyId, leadId }, query);
  }
}
