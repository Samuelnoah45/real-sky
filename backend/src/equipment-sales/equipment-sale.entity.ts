import { OwnedRecord } from '../modules/access/ownership';
import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { numericTransformer } from '../common/numeric.transformer';
import { Customer } from '../customers/customer.entity';
import { Property } from '../properties/property.entity';

export enum SaleStatus {
  Pending = 'pending',
  Paid = 'paid',
  Delivered = 'delivered',
  Cancelled = 'cancelled',
}

@Entity('equipment_sales')
export class EquipmentSale extends OwnedRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  itemName: string;

  @Column({ type: 'int', default: 1 })
  quantity: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, transformer: numericTransformer })
  unitPrice: number;

  @Column({ type: 'date' })
  saleDate: string;

  @Column({ type: 'enum', enum: SaleStatus, enumName: 'equipment_sale_status', default: SaleStatus.Pending })
  status: SaleStatus;

  @Column({ type: 'uuid' })
  customerId: string;

  @ManyToOne(() => Customer, { onDelete: 'RESTRICT', eager: true })
  @JoinColumn({ name: 'customer_id' })
  customer: Customer;

  @Column({ type: 'uuid', nullable: true })
  propertyId: string | null;

  @ManyToOne(() => Property, { onDelete: 'SET NULL', nullable: true, eager: true })
  @JoinColumn({ name: 'property_id' })
  property: Property | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
