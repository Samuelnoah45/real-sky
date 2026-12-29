import { Check, Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { numericTransformer } from '../../common/numeric.transformer';
import { Customer } from '../../customers/customer.entity';
import { OwnedRecord } from '../access/ownership';
import { Lead } from '../leads/lead.entity';
import { Site } from '../sites/site.entity';
import { Unit } from '../sites/unit.entity';
import { Installment } from './installment.entity';
import { PaymentPlan } from './payment-plan.entity';
import { Reservation } from './reservation.entity';

export enum SaleStatus {
  ContractSigned = 'contract_signed',
  // Some money has been confirmed.
  Paying = 'paying',
  // The whole price has been confirmed.
  Completed = 'completed',
  Cancelled = 'cancelled',
}

// A signed contract for one home, with its payment schedule.
@Entity('sales')
@Index('UQ_sales_live_unit', ['unitId'], { unique: true, where: `"status" <> 'cancelled'` })
@Index('UQ_sales_live_lead', ['leadId'], { unique: true, where: `"status" <> 'cancelled'` })
@Index(['companyId', 'status'])
@Check('CHK_sales_price', `"final_price" > 0`)
export class Sale extends OwnedRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  leadId: string;

  @ManyToOne(() => Lead, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'lead_id' })
  lead: Lead;

  @Index()
  @Column({ type: 'uuid' })
  customerId: string;

  @ManyToOne(() => Customer, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'customer_id' })
  customer: Customer;

  @Index()
  @Column({ type: 'uuid' })
  siteId: string;

  @ManyToOne(() => Site, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'site_id' })
  site: Site;

  @Column({ type: 'uuid' })
  unitId: string;

  @ManyToOne(() => Unit, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'unit_id' })
  unit: Unit;

  @Column({ type: 'uuid', nullable: true })
  reservationId: string | null;

  @ManyToOne(() => Reservation, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'reservation_id' })
  reservation: Reservation | null;

  // The salesperson who made the sale. Stays the same when the buyer is handed to someone else.
  @Index()
  @Column({ type: 'uuid', nullable: true })
  soldById: string | null;

  @Column({ type: 'varchar', nullable: true })
  contractNumber: string | null;

  @Column({ type: 'date' })
  signedOn: string;

  @Column({ type: 'numeric', precision: 14, scale: 2, transformer: numericTransformer })
  listPrice: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, transformer: numericTransformer })
  finalPrice: number;

  // Everything confirmed so far, kept in step with the payments.
  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0, transformer: numericTransformer })
  paidAmount: number;

  @Column({ type: 'varchar', default: 'ETB' })
  currency: string;

  @Column({ type: 'uuid', nullable: true })
  paymentPlanId: string | null;

  @ManyToOne(() => PaymentPlan, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'payment_plan_id' })
  paymentPlan: PaymentPlan | null;

  // The plan's name when the contract was signed.
  @Column()
  planName: string;

  @Column({ type: 'enum', enum: SaleStatus, enumName: 'sale_status', default: SaleStatus.ContractSigned })
  status: SaleStatus;

  @Column({ type: 'date', nullable: true })
  handedOverOn: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  cancelledAt: Date | null;

  @Column({ type: 'text', nullable: true })
  cancelledReason: string | null;

  @Column({ type: 'uuid', nullable: true })
  createdById: string | null;

  @OneToMany(() => Installment, (i) => i.sale)
  installments: Installment[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
