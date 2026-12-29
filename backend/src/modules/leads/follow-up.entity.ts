import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { Customer } from '../../customers/customer.entity';
import { OwnedRecord } from '../access/ownership';
import { Lead } from './lead.entity';

export enum FollowUpType {
  Call = 'call',
  Message = 'message',
  Meeting = 'meeting',
  SendInfo = 'send_info',
  Paperwork = 'paperwork',
  Other = 'other',
}

export enum FollowUpStatus {
  Open = 'open',
  Done = 'done',
  Cancelled = 'cancelled',
}

// Something a person has to do for a customer by a given time. The owner does it.
@Entity('follow_ups')
@Index(['companyId', 'status', 'dueAt'])
export class FollowUp extends OwnedRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  customerId: string;

  @ManyToOne(() => Customer, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'customer_id' })
  customer: Customer;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  leadId: string | null;

  @ManyToOne(() => Lead, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'lead_id' })
  lead: Lead | null;

  @Column({ type: 'enum', enum: FollowUpType, enumName: 'follow_up_type', default: FollowUpType.Call })
  type: FollowUpType;

  @Column()
  title: string;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'timestamptz' })
  dueAt: Date;

  @Column({ type: 'boolean', default: false })
  important: boolean;

  @Column({ type: 'enum', enum: FollowUpStatus, enumName: 'follow_up_status', default: FollowUpStatus.Open })
  status: FollowUpStatus;

  // What came of it, or why it was cancelled.
  @Column({ type: 'text', nullable: true })
  result: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  closedAt: Date | null;

  @Column({ type: 'uuid', nullable: true })
  closedById: string | null;

  @Column({ type: 'uuid', nullable: true })
  createdById: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
