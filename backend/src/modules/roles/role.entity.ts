import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { PermissionGrants } from '../access/permissions';

@Entity('roles')
@Index(['companyId', 'key'], { unique: true })
export class Role {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  companyId: string;

  // Stable identifier: the template key for system roles, a slug of the name for custom roles.
  @Column()
  key: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  // True for roles copied from the system templates at signup.
  @Column({ default: false })
  isSystem: boolean;

  // Locked roles (Owner) can't be edited or deleted.
  @Column({ default: false })
  isLocked: boolean;

  // Permission key -> scope (own, team, branch, company).
  @Column({ type: 'jsonb', default: () => `'{}'` })
  permissions: PermissionGrants;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
