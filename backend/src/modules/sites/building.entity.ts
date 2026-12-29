import { Check, Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { Floor } from './floor.entity';
import { BuildStatus, Site } from './site.entity';

// An apartment block or tower. A site of kind "building" has exactly one.
// Villas and row houses don't need one: they belong to the site directly.
@Entity('buildings')
@Index(['siteId', 'code'], { unique: true })
@Check('CHK_buildings_floors', `"floors_above" BETWEEN 0 AND 100 AND "basements" BETWEEN 0 AND 10`)
@Check('CHK_buildings_percent', `"completion_percent" BETWEEN 0 AND 100`)
export class Building {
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

  // Used in home codes: block "B", floor 7, home 4 is B-0704.
  @Column()
  code: string;

  // Floors above the ground floor: 15 for a G+15 building.
  @Column({ type: 'int' })
  floorsAbove: number;

  @Column({ type: 'int', default: 0 })
  basements: number;

  @Column({ type: 'enum', enum: BuildStatus, enumName: 'build_status', default: BuildStatus.Planning })
  status: BuildStatus;

  // How much of it is built.
  @Column({ type: 'smallint', default: 0 })
  completionPercent: number;

  @Column({ type: 'date', nullable: true })
  expectedCompletionOn: string | null;

  @OneToMany(() => Floor, (f) => f.building)
  floors: Floor[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
