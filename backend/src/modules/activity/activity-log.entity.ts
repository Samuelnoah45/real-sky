import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

// Append-only audit log of who did what.
@Entity('activity_logs')
@Index(['companyId', 'createdAt'])
@Index(['companyId', 'entityType', 'entityId'])
export class ActivityLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  companyId: string;

  // Null for system actions and failed sign-ins.
  @Index()
  @Column({ type: 'uuid', nullable: true })
  actorUserId: string | null;

  // Branch and team of the actor at the time, so scoped reads work without joins.
  @Column({ type: 'uuid', nullable: true })
  actorBranchId: string | null;

  @Column({ type: 'uuid', nullable: true })
  actorTeamId: string | null;

  // e.g. "user.invited", "user.suspended", "role.updated", "customer.assigned"
  @Column()
  action: string;

  @Column()
  entityType: string;

  @Column({ type: 'uuid', nullable: true })
  entityId: string | null;

  @Column({ type: 'text' })
  summary: string;

  // Before/after values of the fields that changed.
  @Column({ type: 'jsonb', nullable: true })
  changes: Record<string, { from: unknown; to: unknown }> | null;

  @Column({ type: 'varchar', nullable: true })
  ip: string | null;

  @Column({ type: 'varchar', nullable: true })
  userAgent: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
