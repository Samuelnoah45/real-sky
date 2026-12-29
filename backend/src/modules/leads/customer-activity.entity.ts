import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Customer } from '../../customers/customer.entity';
import { Lead } from './lead.entity';

export enum ActivityType {
  // Written by people
  Note = 'note',
  Call = 'call',
  Sms = 'sms',
  Telegram = 'telegram',
  WhatsApp = 'whatsapp',
  Email = 'email',
  Meeting = 'meeting',
  // Written by Real Estate Sky
  LeadCreated = 'lead_created',
  StageChange = 'stage_change',
  Assigned = 'assigned',
  FollowUp = 'follow_up',
  Visit = 'visit',
  Reservation = 'reservation',
  Sale = 'sale',
  Payment = 'payment',
}

export const CONTACT_TYPES = [ActivityType.Call, ActivityType.Sms, ActivityType.Telegram, ActivityType.WhatsApp, ActivityType.Email, ActivityType.Meeting];
export const MANUAL_TYPES = [ActivityType.Note, ...CONTACT_TYPES];

export enum ContactOutcome {
  Reached = 'reached',
  NoAnswer = 'no_answer',
  CallBack = 'call_back',
  WrongNumber = 'wrong_number',
}

export enum ContactDirection {
  Outbound = 'outbound',
  Inbound = 'inbound',
}

// Everything that happened with a customer, in order: calls, messages and notes people
// log, plus the stage changes, hand-overs, follow-ups, visits, reservations, sales
// and payments Real Estate Sky adds itself.
// Append only. leadId is empty for contact that isn't about one lead.
@Entity('customer_activities')
@Index(['customerId', 'occurredAt'])
@Index(['leadId', 'occurredAt'])
@Index(['companyId', 'userId', 'occurredAt'])
export class CustomerActivity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  companyId: string;

  @Column({ type: 'uuid' })
  customerId: string;

  @ManyToOne(() => Customer, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'customer_id' })
  customer: Customer;

  @Column({ type: 'uuid', nullable: true })
  leadId: string | null;

  @ManyToOne(() => Lead, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'lead_id' })
  lead: Lead | null;

  @Column({ type: 'uuid', nullable: true })
  userId: string | null;

  @Column({ type: 'enum', enum: ActivityType, enumName: 'customer_activity_type' })
  type: ActivityType;

  @Column({ type: 'enum', enum: ContactDirection, enumName: 'contact_direction', nullable: true })
  direction: ContactDirection | null;

  @Column({ type: 'enum', enum: ContactOutcome, enumName: 'contact_outcome', nullable: true })
  outcome: ContactOutcome | null;

  @Column({ type: 'text' })
  body: string;

  // Details for entries Real Estate Sky writes, e.g. { from, to } for a stage change.
  @Column({ type: 'jsonb', nullable: true })
  meta: Record<string, unknown> | null;

  @Column({ type: 'timestamptz' })
  occurredAt: Date;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
