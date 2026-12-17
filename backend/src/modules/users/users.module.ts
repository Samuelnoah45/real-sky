import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ActivityLog } from '../activity/activity-log.entity';
import { PasswordReset } from '../auth/password-reset.entity';
import { SessionsModule } from '../auth/sessions.module';
import { Company } from '../companies/company.entity';
import { Branch } from '../org/branch.entity';
import { Team } from '../org/team.entity';
import { Role } from '../roles/role.entity';
import { RolesModule } from '../roles/roles.module';
import { Invitation } from './invitation.entity';
import { MeController } from './me.controller';
import { MeService } from './me.service';
import { User } from './user.entity';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, Role, Invitation, PasswordReset, Branch, Team, Company, ActivityLog]),
    RolesModule,
    SessionsModule,
  ],
  controllers: [UsersController, MeController],
  providers: [UsersService, MeService],
  exports: [UsersService],
})
export class UsersModule {}
