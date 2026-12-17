import { OwnedRecord } from '../modules/access/ownership';
import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

export enum CustomerType {
  Buyer = 'buyer',
  Seller = 'seller',
  Tenant = 'tenant',
  Landlord = 'landlord',
}

@Entity('customers')
@Index(['companyId', 'email'], { unique: true, where: 'email IS NOT NULL' })
export class Customer extends OwnedRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  fullName: string;

  @Column({ type: 'varchar', nullable: true })
  email: string | null;

  @Column({ type: 'varchar', nullable: true })
  phone: string | null;

  @Column({ type: 'enum', enum: CustomerType, enumName: 'customer_type', default: CustomerType.Buyer })
  type: CustomerType;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
