import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../companies/company.entity';
import { RolesModule } from '../roles/roles.module';
import { Invitation } from '../users/invitation.entity';
import { User } from '../users/user.entity';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PasswordReset } from './password-reset.entity';

@Module({
  imports: [TypeOrmModule.forFeature([User, Company, Invitation, PasswordReset]), RolesModule],
  controllers: [AuthController],
  providers: [AuthService],
})
export class AuthModule {}
