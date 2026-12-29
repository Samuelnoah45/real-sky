import { Check, Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { numericTransformer } from '../../common/numeric.transformer';
import { Customer } from '../../customers/customer.entity';
import { OwnedRecord } from '../access/ownership';
import { Building } from '../sites/building.entity';
import { Site } from '../sites/site.entity';
import { Unit } from '../sites/unit.entity';
import { LeadStage, LostReason } from './pipeline';

export enum LeadSource {
  // The salesperson went out and found the customer.
  Field = 'field',
  Referral = 'referral',
  Phone = 'phone',
  WalkIn = 'walk_in',
  Telegram = 'telegram',
  Facebook = 'facebook',
  TikTok = 'tiktok',
  Website = 'website',
  Billboard = 'billboard',
  Expo = 'expo',
  Other = 'other',
}

export enum LeadPriority {
  Hot = 'hot',
  Warm = 'warm',
  Cold = 'cold',
}

// One buying interest of a customer, moving through the pipeline. The owner is the
// salesperson working it now; broughtInById is the salesperson who brought the customer
// in, and stays the same when the lead is handed to someone else.
@Entity('leads')
@Index(['companyId', 'stage'])
// One buyer per home: only one lead can hold a home from Reserved on.
@Index('UQ_leads_home_holder', ['unitId'], { unique: true, where: `"stage" IN ('reserved', 'contract_signed', 'paying', 'handed_over')` })
@Check('CHK_leads_lost_reason', `("stage" = 'lost') = ("lost_reason" IS NOT NULL)`)
export class Lead extends OwnedRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  customerId: string;

  @ManyToOne(() => Customer, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'customer_id' })
  customer: Customer;

  // Where they want to buy: a site, a building in it, or one home. A home fills in the rest.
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

  // Empty when the customer came through the company itself, such as an ad or a walk-in.
  @Index()
  @Column({ type: 'uuid', nullable: true })
  broughtInById: string | null;

  @Column({ type: 'enum', enum: LeadStage, enumName: 'lead_stage', default: LeadStage.New })
  stage: LeadStage;

  @Column({ type: 'enum', enum: LeadSource, enumName: 'lead_source', default: LeadSource.Field })
  source: LeadSource;

  @Column({ type: 'enum', enum: LeadPriority, enumName: 'lead_priority', default: LeadPriority.Warm })
  priority: LeadPriority;

  // What they can spend, in the company currency.
  @Column({ type: 'numeric', precision: 14, scale: 2, nullable: true, transformer: numericTransformer })
  budget: number | null;

  @Column({ type: 'int', nullable: true })
  bedrooms: number | null;

  @Column({ type: 'varchar', nullable: true })
  preferredArea: string | null;

  @Column({ type: 'text', nullable: true })
  requirements: string | null;

  // Name of the person who referred them.
  @Column({ type: 'varchar', nullable: true })
  referredBy: string | null;

  @Column({ type: 'date', nullable: true })
  expectedCloseOn: string | null;

  @Column({ type: 'enum', enum: LostReason, enumName: 'lead_lost_reason', nullable: true })
  lostReason: LostReason | null;

  @Column({ type: 'timestamptz' })
  stageChangedAt: Date;

  // First time someone actually reached the customer. Used for response time.
  @Column({ type: 'timestamptz', nullable: true })
  firstContactedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  lastContactedAt: Date | null;

  // Last thing anyone did on the lead. Used to spot leads that went quiet.
  @Index()
  @Column({ type: 'timestamptz' })
  lastActivityAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  wonAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  closedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
