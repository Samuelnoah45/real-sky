import { Check, Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { numericTransformer } from '../../common/numeric.transformer';
import { Customer } from '../../customers/customer.entity';
import { OwnedRecord } from '../access/ownership';
import { Lead } from '../leads/lead.entity';
import { PaymentReceipt } from './payment-receipt.entity';
import { Reservation } from './reservation.entity';
import { Sale } from './sale.entity';

export enum PaymentStatus {
  // Uploaded, waiting for finance to check the receipt. Doesn't count yet.
  Pending = 'pending_confirmation',
  Confirmed = 'confirmed',
  // Finance sent it back to the salesperson with a reason.
  Rejected = 'rejected',
  // Confirmed by mistake and undone by a second row with the opposite amount.
  Reversed = 'reversed',
}

export enum PaymentMethod {
  BankTransfer = 'bank_transfer',
  Cash = 'cash',
  MobileMoney = 'mobile_money',
  Cheque = 'cheque',
}

// Money a buyer paid the company, tracked from the receipt they brought in. Never deleted.
// Confirmed and reversed rows together add up to what was really received.
@Entity('payments')
@Index(['companyId', 'status', 'createdAt'])
@Index(['companyId', 'reference'])
// A receipt counts once: the same bank and reference number can't be used twice.
@Index('UQ_payments_reference', ['companyId', 'bank', 'reference'], { unique: true, where: `"reference" IS NOT NULL AND "status" IN ('pending_confirmation', 'confirmed') AND "reverses_payment_id" IS NULL` })
@Index('UQ_payments_reverses', ['reversesPaymentId'], { unique: true, where: `"reverses_payment_id" IS NOT NULL` })
@Check('CHK_payments_amount', `("reverses_payment_id" IS NULL AND "amount" > 0) OR ("reverses_payment_id" IS NOT NULL AND "amount" < 0)`)
@Check('CHK_payments_target', `"sale_id" IS NOT NULL OR "reservation_id" IS NOT NULL`)
@Check('CHK_payments_rejected', `("status" = 'rejected') = ("rejected_reason" IS NOT NULL)`)
export class Payment extends OwnedRecord {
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

  // A payment made while the home was only reserved keeps its reservation after the sale.
  @Index()
  @Column({ type: 'uuid', nullable: true })
  reservationId: string | null;

  @ManyToOne(() => Reservation, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'reservation_id' })
  reservation: Reservation | null;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  saleId: string | null;

  @ManyToOne(() => Sale, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'sale_id' })
  sale: Sale | null;

  @Column({ type: 'numeric', precision: 14, scale: 2, transformer: numericTransformer })
  amount: number;

  @Column({ type: 'varchar', default: 'ETB' })
  currency: string;

  @Column({ type: 'enum', enum: PaymentMethod, enumName: 'payment_method' })
  method: PaymentMethod;

  // Empty text, not null, when it doesn't apply, so the unique index treats it as a value.
  @Column({ type: 'varchar', default: '' })
  bank: string;

  @Column({ type: 'varchar', nullable: true })
  reference: string | null;

  @Column({ type: 'date' })
  paidOn: string;

  @Column({ type: 'enum', enum: PaymentStatus, enumName: 'payment_status', default: PaymentStatus.Pending })
  status: PaymentStatus;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ type: 'text', nullable: true })
  rejectedReason: string | null;

  @Column({ type: 'uuid', nullable: true })
  reversesPaymentId: string | null;

  @ManyToOne(() => Payment, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'reverses_payment_id' })
  reverses: Payment | null;

  @Column({ type: 'uuid', nullable: true })
  uploadedById: string | null;

  // Who confirmed or rejected it last.
  @Column({ type: 'uuid', nullable: true })
  checkedById: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  checkedAt: Date | null;

  @OneToMany(() => PaymentReceipt, (r) => r.payment)
  receipts: PaymentReceipt[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
