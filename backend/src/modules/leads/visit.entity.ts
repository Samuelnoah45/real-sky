import { Check, Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { Customer } from '../../customers/customer.entity';
import { OwnedRecord } from '../access/ownership';
import { Building } from '../sites/building.entity';
import { Site } from '../sites/site.entity';
import { Unit } from '../sites/unit.entity';
import { Lead } from './lead.entity';

export enum VisitKind {
  // At the building site.
  Site = 'site',
  // The customer comes to the office.
  Office = 'office',
  // The salesperson goes to the customer.
  Customer = 'customer',
  Virtual = 'virtual',
}

export enum VisitStatus {
  Scheduled = 'scheduled',
  Completed = 'completed',
  NoShow = 'no_show',
  Cancelled = 'cancelled',
}

// A meeting in person (or by video) with a customer. The owner is the salesperson hosting it.
@Entity('visits')
@Index(['companyId', 'status', 'scheduledAt'])
@Index(['ownerUserId', 'scheduledAt'])
@Check('CHK_visits_interest', `"interest" IS NULL OR "interest" BETWEEN 1 AND 5`)
@Check('CHK_visits_duration', `"duration_minutes" BETWEEN 5 AND 1440`)
export class Visit extends OwnedRecord {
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

  // What is being shown: a site, a building in it, or one home.
  @Index()
  @Column({ type: 'uuid', nullable: true })
  siteId: string | null;

  @ManyToOne(() => Site, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'site_id' })
  site: Site | null;

  @Column({ type: 'uuid', nullable: true })
  buildingId: string | null;

  @ManyToOne(() => Building, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'building_id' })
  building: Building | null;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  unitId: string | null;

  @ManyToOne(() => Unit, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'unit_id' })
  unit: Unit | null;

  @Column({ type: 'enum', enum: VisitKind, enumName: 'visit_kind', default: VisitKind.Site })
  kind: VisitKind;

  @Column({ type: 'enum', enum: VisitStatus, enumName: 'visit_status', default: VisitStatus.Scheduled })
  status: VisitStatus;

  @Column({ type: 'timestamptz' })
  scheduledAt: Date;

  @Column({ type: 'int', default: 60 })
  durationMinutes: number;

  @Column({ type: 'varchar', nullable: true })
  meetingPoint: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  // How many people came, the customer included.
  @Column({ type: 'int', nullable: true })
  partySize: number | null;

  // 1 (not interested) to 5 (ready to buy), filled in after the visit.
  @Column({ type: 'smallint', nullable: true })
  interest: number | null;

  // What the customer said, or why they didn't come.
  @Column({ type: 'text', nullable: true })
  feedback: string | null;

  @Column({ type: 'int', default: 0 })
  rescheduledCount: number;

  @Column({ type: 'timestamptz', nullable: true })
  closedAt: Date | null;

  @Column({ type: 'uuid', nullable: true })
  createdById: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
