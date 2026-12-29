import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../companies/company.entity';
import { FilesModule } from '../files/files.module';
import { LeadsModule } from '../leads/leads.module';
import { SitesModule } from '../sites/sites.module';
import { Installment } from './installment.entity';
import { PaymentPlan } from './payment-plan.entity';
import { PaymentPlansService } from './payment-plans.service';
import { PaymentReceipt } from './payment-receipt.entity';
import { Payment } from './payment.entity';
import { PaymentsService } from './payments.service';
import { Reservation } from './reservation.entity';
import { ReservationsService } from './reservations.service';
import { Sale } from './sale.entity';
import { PaymentPlansController, PaymentsController, ReservationsController, SalesController } from './sales.controller';
import { SalesService } from './sales.service';

// Payment plans, reservations, sales with their installments, and payments tracked from receipts.
@Module({
  imports: [TypeOrmModule.forFeature([PaymentPlan, Reservation, Sale, Installment, Payment, PaymentReceipt, Company]), LeadsModule, SitesModule, FilesModule],
  controllers: [PaymentPlansController, ReservationsController, SalesController, PaymentsController],
  providers: [PaymentPlansService, ReservationsService, SalesService, PaymentsService],
})
export class SalesModule {}
