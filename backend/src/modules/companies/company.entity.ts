import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

export enum CompanyStatus {
  Active = 'active',
  Suspended = 'suspended',
}

export interface CompanySettings {
  defaultLanguage: 'am' | 'en';
  calendar: 'ethiopian' | 'gregorian';
  currency: string;
  // Password and session rules for staff accounts.
  inviteExpiryDays: number;
  maxFailedLogins: number;
  lockoutMinutes: number;
  // Days without any activity before an open lead counts as quiet.
  staleLeadDays: number;
  // How long a home is held for a buyer. 0 means until someone ends the reservation.
  reservationDays: number;
  // What a buyer pays to hold a home. 0 means there is no fee.
  reservationFee: number;
}

export const DEFAULT_COMPANY_SETTINGS: CompanySettings = {
  defaultLanguage: 'en',
  calendar: 'gregorian',
  currency: 'ETB',
  inviteExpiryDays: 7,
  maxFailedLogins: 5,
  lockoutMinutes: 15,
  staleLeadDays: 7,
  reservationDays: 7,
  reservationFee: 0,
};

@Entity('companies')
export class Company {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ unique: true })
  slug: string;

  @Column({ type: 'varchar', nullable: true })
  phone: string | null;

  @Column({ type: 'varchar', nullable: true })
  city: string | null;

  @Column({ type: 'enum', enum: CompanyStatus, enumName: 'company_status', default: CompanyStatus.Active })
  status: CompanyStatus;

  @Column({ type: 'jsonb', default: () => `'${JSON.stringify(DEFAULT_COMPANY_SETTINGS)}'` })
  settings: CompanySettings;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
