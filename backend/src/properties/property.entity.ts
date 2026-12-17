import { OwnedRecord } from '../modules/access/ownership';
import { numericTransformer } from '../common/numeric.transformer';
import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

export enum PropertyType {
  House = 'house',
  Apartment = 'apartment',
  Land = 'land',
  Commercial = 'commercial',
}

export enum PropertyStatus {
  Available = 'available',
  Reserved = 'reserved',
  Sold = 'sold',
  Rented = 'rented',
}

@Entity('properties')
export class Property extends OwnedRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  title: string;

  @Column()
  address: string;

  @Column()
  city: string;

  @Column({ type: 'enum', enum: PropertyType, enumName: 'property_type', default: PropertyType.House })
  type: PropertyType;

  @Column({ type: 'enum', enum: PropertyStatus, enumName: 'property_status', default: PropertyStatus.Available })
  status: PropertyStatus;

  @Column({ type: 'numeric', precision: 14, scale: 2, transformer: numericTransformer })
  price: number;

  @Column({ type: 'int', nullable: true })
  bedrooms: number | null;

  @Column({ type: 'int', nullable: true })
  bathrooms: number | null;

  @Column({ type: 'numeric', precision: 10, scale: 2, nullable: true, comment: 'Square metres', transformer: numericTransformer })
  area: number | null;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
