import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../users/user.entity';
import { Building } from './building.entity';
import { Floor } from './floor.entity';
import { SiteMember } from './site-member.entity';
import { Site } from './site.entity';
import { SitesController } from './sites.controller';
import { SitesService } from './sites.service';
import { UnitType } from './unit-type.entity';
import { Unit } from './unit.entity';
import { UnitsService } from './units.service';

@Module({
  imports: [TypeOrmModule.forFeature([Site, SiteMember, Building, Floor, UnitType, Unit, User])],
  controllers: [SitesController],
  providers: [SitesService, UnitsService],
  exports: [SitesService, UnitsService],
})
export class SitesModule {}
