import { IsISO8601, IsOptional, IsString, IsUUID } from 'class-validator';
import { PageQueryDto } from '../../common/pagination';

export class ActivityQueryDto extends PageQueryDto {
  @IsOptional()
  @IsUUID()
  actorUserId?: string;

  @IsOptional()
  @IsString()
  entityType?: string;

  @IsOptional()
  @IsUUID()
  entityId?: string;

  @IsOptional()
  @IsString()
  action?: string;

  @IsOptional()
  @IsISO8601()
  from?: string;

  @IsOptional()
  @IsISO8601()
  to?: string;
}
