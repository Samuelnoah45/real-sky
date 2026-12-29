import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { numericTransformer } from '../../common/numeric.transformer';
import { Customer } from '../../customers/customer.entity';
import { OwnedRecord } from '../access/ownership';
import { Lead } from '../leads/lead.entity';
import { Unit } from '../sites/unit.entity';

export enum ReservationStatus {
  Active = 'active',
  // The buyer signed: the reservation became a sale.
  Converted = 'converted',
  Expired = 'expired',
  Cancelled = 'cancelled',
}

// A home held for one buyer for a while. It is made when a lead moves to Reserved.
@Entity('reservations')
@Index('UQ_reservations_active_unit', ['unitId'], { unique: true, where: `"status" = 'active'` })
@Index('UQ_reservations_active_lead', ['leadId'], { unique: true, where: `"status" = 'active'` })
@Index(['companyId', 'status', 'expiresAt'])
export class Reservation extends OwnedRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  leadId: string;

  @ManyToOne(() => Lead, { onDelete: 'CASCADE' })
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
  unitId: string;

  @ManyToOne(() => Unit, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'unit_id' })
  unit: Unit;

  @Column({ type: 'enum', enum: ReservationStatus, enumName: 'reservation_status', default: ReservationStatus.Active })
  status: ReservationStatus;

  // The home's price when it was reserved. The buyer keeps it even if the price changes.
  @Column({ type: 'numeric', precision: 14, scale: 2, nullable: true, transformer: numericTransformer })
  price: number | null;

  // What the company asked for to hold the home. 0 when there is no fee.
  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0, transformer: numericTransformer })
  feeAmount: number;

  // Empty when the company holds homes with no time limit.
  @Column({ type: 'timestamptz', nullable: true })
  expiresAt: Date | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  closedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  closedReason: string | null;

  @Column({ type: 'uuid', nullable: true })
  createdById: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
