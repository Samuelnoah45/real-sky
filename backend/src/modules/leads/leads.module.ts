import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CustomersModule } from '../../customers/customers.module';
import { Company } from '../companies/company.entity';
import { SitesModule } from '../sites/sites.module';
import { CustomerActivity } from './customer-activity.entity';
import { CustomerTrackingService } from './customer-tracking.service';
import { FollowUp } from './follow-up.entity';
import { FollowUpsService } from './follow-ups.service';
import { HistoryService } from './history.service';
import { LeadAccessService } from './lead-access.service';
import { LeadReportsService } from './lead-reports.service';
import { Lead } from './lead.entity';
import { LeadsController } from './leads.controller';
import { LeadsService } from './leads.service';
import { FollowUpsController, VisitsController } from './planning.controller';
import { Visit } from './visit.entity';
import { VisitsService } from './visits.service';

// Customer tracking: the lead pipeline, follow-ups, visits and the customer history.
@Module({
  imports: [TypeOrmModule.forFeature([Lead, CustomerActivity, FollowUp, Visit, Company]), CustomersModule, SitesModule],
  controllers: [LeadsController, FollowUpsController, VisitsController],
  providers: [LeadsService, LeadAccessService, HistoryService, FollowUpsService, VisitsService, CustomerTrackingService, LeadReportsService],
  exports: [LeadsService, LeadAccessService, HistoryService],
})
export class LeadsModule {}
