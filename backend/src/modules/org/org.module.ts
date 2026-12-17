import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../users/user.entity';
import { Branch } from './branch.entity';
import { OrgController } from './org.controller';
import { OrgService } from './org.service';
import { Team } from './team.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Branch, Team, User])],
  controllers: [OrgController],
  providers: [OrgService],
  exports: [OrgService],
})
export class OrgModule {}
