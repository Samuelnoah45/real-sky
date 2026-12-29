import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Building } from './building.entity';

export enum FloorUse {
  Homes = 'homes',
  Shops = 'shops',
  Parking = 'parking',
  Shared = 'shared',
}

// One level of a building: 0 is the ground floor, -1 the first basement.
@Entity('floors')
@Index(['buildingId', 'number'], { unique: true })
export class Floor {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  companyId: string;

  @Column({ type: 'uuid' })
  buildingId: string;

  @ManyToOne(() => Building, (b) => b.floors, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'building_id' })
  building: Building;

  @Column({ type: 'int' })
  number: number;

  @Column()
  label: string;

  @Column({ type: 'enum', enum: FloorUse, enumName: 'floor_use', default: FloorUse.Homes })
  use: FloorUse;
}
