import { OmitType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumberString,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { PageQueryDto } from '../../../common/pagination';

// Fields an admin can set on a user (profile, placement and sales details).
export class UserDetailsDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  fullName?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  jobTitle?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  employeeCode?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsDateString()
  hiredOn?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  branchId?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  teamId?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  managerId?: string | null;

  // Percent of the sale price, e.g. "2.50".
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsNumberString()
  commissionRate?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsNumberString()
  monthlyTargetAmount?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Type(() => Number)
  @IsInt()
  @Min(0)
  monthlyTargetUnits?: number | null;

  @IsOptional()
  @IsIn(['am', 'en'])
  language?: string;
}

export class InviteUserDto extends OmitType(UserDetailsDto, ['fullName'] as const) {
  @IsEmail()
  email: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  fullName: string;

  @IsUUID()
  roleId: string;
}

export class UpdateUserDto extends UserDetailsDto {}

export class ChangeRoleDto {
  @IsUUID()
  roleId: string;
}

export class StatusChangeDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class DeactivateUserDto extends StatusChangeDto {
  // Move this user's customers, open leads and properties to someone else first.
  @IsOptional()
  @IsUUID()
  transferToUserId?: string;
}

export class TransferRecordsDto {
  @IsUUID()
  toUserId: string;

  @IsOptional()
  @IsBoolean()
  customers?: boolean;

  @IsOptional()
  @IsBoolean()
  properties?: boolean;

  // Open leads, with their open follow-ups and booked visits.
  @IsOptional()
  @IsBoolean()
  leads?: boolean;
}

export const USER_SORTS = ['fullName', '-fullName', 'createdAt', '-createdAt', 'lastLoginAt', '-lastLoginAt', 'status', '-status'];

export class UserQueryDto extends PageQueryDto {
  // Comma-separated: invited,active,suspended,deactivated
  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsUUID()
  roleId?: string;

  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsUUID()
  teamId?: string;

  @IsOptional()
  @IsUUID()
  managerId?: string;

  @IsOptional()
  @IsIn(USER_SORTS)
  sort?: string;
}
