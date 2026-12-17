import { IsNotEmpty, IsObject, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateRoleDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  description?: string;

  // Permission key -> scope. Unknown keys are dropped.
  @IsOptional()
  @IsObject()
  permissions?: Record<string, string>;

  // Start from another role's permissions.
  @IsOptional()
  @IsUUID()
  copyFromRoleId?: string;
}

export class UpdateRoleDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  description?: string;

  @IsOptional()
  @IsObject()
  permissions?: Record<string, string>;
}
