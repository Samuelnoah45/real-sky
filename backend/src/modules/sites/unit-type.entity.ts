import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { numericTransformer } from '../../common/numeric.transformer';
import { Site } from './site.entity';

export enum UnitKind {
  Apartment = 'apartment',
  Studio = 'studio',
  Duplex = 'duplex',
  Penthouse = 'penthouse',
  Villa = 'villa',
  Townhouse = 'townhouse',
  RowHouse = 'row_house',
  Shop = 'shop',
  Office = 'office',
}

// Homes that stand on their own ground instead of on a floor of a building.
export const HOUSE_KINDS = [UnitKind.Villa, UnitKind.Townhouse, UnitKind.RowHouse];
export const isHouse = (kind: UnitKind) => HOUSE_KINDS.includes(kind);

// A layout sold many times in one site, such as "2 bedroom, type B".
@Entity('unit_types')
@Index(['siteId', 'name'], { unique: true })
export class UnitType {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  companyId: string;

  @Column({ type: 'uuid' })
  siteId: string;

  @ManyToOne(() => Site, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'site_id' })
  site: Site;

  @Column()
  name: string;

  @Column({ type: 'enum', enum: UnitKind, enumName: 'unit_kind', default: UnitKind.Apartment })
  kind: UnitKind;

  @Column({ type: 'int', nullable: true })
  bedrooms: number | null;

  @Column({ type: 'int', nullable: true })
  bathrooms: number | null;

  // Built-up area.
  @Column({ type: 'numeric', precision: 10, scale: 2, nullable: true, transformer: numericTransformer })
  sizeM2: number | null;

  // Land that comes with a villa or row house.
  @Column({ type: 'numeric', precision: 10, scale: 2, nullable: true, transformer: numericTransformer })
  plotAreaM2: number | null;

  // Floors inside the home: 2 for a G+1 villa.
  @Column({ type: 'int', nullable: true })
  storeys: number | null;

  // Starting price for new homes of this type.
  @Column({ type: 'numeric', precision: 14, scale: 2, nullable: true, transformer: numericTransformer })
  price: number | null;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
