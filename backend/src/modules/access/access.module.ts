import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserSession } from '../auth/session.entity';
import { Company } from '../companies/company.entity';
import { Team } from '../org/team.entity';
import { User } from '../users/user.entity';
import { AuthGuard } from './auth.guard';
import { OwnershipService } from './ownership';

// Registers the auth guard for every route (routes opt out with @Public()) and shares
// the ownership helper used by sales record modules.
@Global()
@Module({
  imports: [TypeOrmModule.forFeature([User, UserSession, Team, Company])],
  providers: [{ provide: APP_GUARD, useClass: AuthGuard }, OwnershipService],
  exports: [OwnershipService],
})
export class AccessModule {}
