import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { numericTransformer } from '../../common/numeric.transformer';

export enum SiteKind {
  // One apartment building on its own plot.
  Building = 'building',
  // A gated area with several blocks, villas or both, and shared facilities.
  Compound = 'compound',
}

export enum BuildStatus {
  Planning = 'planning',
  UnderConstruction = 'under_construction',
  Completed = 'completed',
}

// A place where the company builds and sells homes. Salespeople are grouped by site.
@Entity('sites')
@Index(['companyId', 'code'], { unique: true })
export class Site {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  companyId: string;

  @Column()
  name: string;

  // Short code staff use, such as "AYAT".
  @Column()
  code: string;

  @Column({ type: 'enum', enum: SiteKind, enumName: 'site_kind' })
  kind: SiteKind;

  @Column({ type: 'enum', enum: BuildStatus, enumName: 'build_status', default: BuildStatus.Planning })
  status: BuildStatus;

  @Column({ type: 'varchar', nullable: true })
  city: string | null;

  @Column({ type: 'varchar', nullable: true })
  subCity: string | null;

  @Column({ type: 'varchar', nullable: true })
  address: string | null;

  @Column({ type: 'numeric', precision: 12, scale: 2, nullable: true, transformer: numericTransformer })
  landAreaM2: number | null;

  @Column({ type: 'date', nullable: true })
  expectedCompletionOn: string | null;

  // What everyone who lives there shares: parking, generator, playground, guards...
  @Column({ type: 'text', array: true, default: '{}' })
  sharedAreas: string[];

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
