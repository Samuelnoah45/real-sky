import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { numericTransformer } from '../../common/numeric.transformer';
import { Building } from './building.entity';
import { Floor } from './floor.entity';
import { Site } from './site.entity';
import { UnitKind, UnitType } from './unit-type.entity';

export enum UnitStatus {
  Available = 'available',
  Reserved = 'reserved',
  Sold = 'sold',
  // Kept off sale by the company, for example for a landowner or a show home.
  Blocked = 'blocked',
}

// One thing the company sells: an apartment, a villa or a shop. An apartment sits on a
// floor of a building; a villa or row house has only a site.
@Entity('units')
@Index(['siteId', 'code'], { unique: true })
@Index(['companyId', 'status'])
export class Unit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  companyId: string;

  @Column({ type: 'uuid' })
  siteId: string;

  @ManyToOne(() => Site, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'site_id' })
  site: Site;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  buildingId: string | null;

  @ManyToOne(() => Building, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'building_id' })
  building: Building | null;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  floorId: string | null;

  @ManyToOne(() => Floor, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'floor_id' })
  floor: Floor | null;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  unitTypeId: string | null;

  @ManyToOne(() => UnitType, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'unit_type_id' })
  unitType: UnitType | null;

  // The number on the door: "B-0704" in a compound, "0704" in a single building, "V-12" for a villa.
  @Column()
  code: string;

  @Column({ type: 'enum', enum: UnitKind, enumName: 'unit_kind', default: UnitKind.Apartment })
  kind: UnitKind;

  @Column({ type: 'int', nullable: true })
  bedrooms: number | null;

  @Column({ type: 'int', nullable: true })
  bathrooms: number | null;

  @Column({ type: 'numeric', precision: 10, scale: 2, nullable: true, transformer: numericTransformer })
  sizeM2: number | null;

  @Column({ type: 'numeric', precision: 10, scale: 2, nullable: true, transformer: numericTransformer })
  plotAreaM2: number | null;

  @Column({ type: 'numeric', precision: 14, scale: 2, nullable: true, transformer: numericTransformer })
  price: number | null;

  @Column({ type: 'enum', enum: UnitStatus, enumName: 'unit_status', default: UnitStatus.Available })
  status: UnitStatus;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
