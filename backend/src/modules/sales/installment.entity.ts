import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { numericTransformer } from '../../common/numeric.transformer';
import { Sale } from './sale.entity';

// One payment a buyer owes. paidAmount is worked out from the sale's confirmed payments.
@Entity('installments')
@Index(['saleId', 'sequence'], { unique: true })
@Index(['companyId', 'dueOn'])
@Check('CHK_installments_amounts', `"amount" > 0 AND "paid_amount" >= 0 AND "paid_amount" <= "amount"`)
export class Installment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  companyId: string;

  @Column({ type: 'uuid' })
  saleId: string;

  @ManyToOne(() => Sale, (s) => s.installments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sale_id' })
  sale: Sale;

  @Column({ type: 'int' })
  sequence: number;

  @Column()
  label: string;

  // Empty while the building stage in `milestone` hasn't been reached.
  @Column({ type: 'date', nullable: true })
  dueOn: string | null;

  @Column({ type: 'varchar', nullable: true })
  milestone: string | null;

  @Column({ type: 'numeric', precision: 14, scale: 2, transformer: numericTransformer })
  amount: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0, transformer: numericTransformer })
  paidAmount: number;
}
