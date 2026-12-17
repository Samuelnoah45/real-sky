import { IsBoolean, IsNotEmpty, IsNumberString, IsOptional, IsString, IsUUID, Matches, MaxLength, ValidateIf } from 'class-validator';
import { PartialType } from '@nestjs/mapped-types';

export class CreateBranchDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name: string;

  @Matches(/^[A-Z0-9_-]{2,12}$/, { message: 'Code must be 2 to 12 capital letters, digits, - or _' })
  code: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  managerUserId?: string | null;
}

export class UpdateBranchDto extends PartialType(CreateBranchDto) {
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateTeamDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name: string;

  @IsUUID()
  branchId: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  leaderUserId?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsNumberString()
  monthlyTargetAmount?: string | null;
}

export class UpdateTeamDto extends PartialType(CreateTeamDto) {
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
