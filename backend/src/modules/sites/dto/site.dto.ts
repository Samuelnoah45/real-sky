import { OmitType, PartialType } from '@nestjs/mapped-types';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PageQueryDto } from '../../../common/pagination';
import { FloorUse } from '../floor.entity';
import { BuildStatus, SiteKind } from '../site.entity';
import { UnitKind } from '../unit-type.entity';
import { UnitStatus } from '../unit.entity';

const upper = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value);
const CODE = /^[A-Z0-9][A-Z0-9_-]{0,11}$/;
const CODE_MESSAGE = 'code can have up to 12 letters, numbers and dashes';

export class CreateBuildingDto {
  @IsString() @IsNotEmpty() @MaxLength(80) name: string;
  @Transform(upper) @Matches(CODE, { message: CODE_MESSAGE }) code: string;
  // 15 for a G+15 building.
  @IsInt() @Min(0) @Max(100) floorsAbove: number;
  @IsOptional() @IsInt() @Min(0) @Max(10) basements?: number;
  @IsOptional() @IsEnum(BuildStatus) status?: BuildStatus;
  @IsOptional() @IsInt() @Min(0) @Max(100) completionPercent?: number;
  @IsOptional() @IsDateString() expectedCompletionOn?: string | null;
}
export class UpdateBuildingDto extends PartialType(CreateBuildingDto) {}

export class CreateSiteDto {
  @IsString() @IsNotEmpty() @MaxLength(120) name: string;
  @Transform(upper) @Matches(CODE, { message: CODE_MESSAGE }) code: string;
  @IsEnum(SiteKind) kind: SiteKind;
  @IsOptional() @IsEnum(BuildStatus) status?: BuildStatus;
  @IsOptional() @IsString() @MaxLength(80) city?: string | null;
  @IsOptional() @IsString() @MaxLength(80) subCity?: string | null;
  @IsOptional() @IsString() @MaxLength(200) address?: string | null;
  @IsOptional() @IsNumber() @Min(0) landAreaM2?: number | null;
  @IsOptional() @IsDateString() expectedCompletionOn?: string | null;
  @IsOptional() @IsArray() @ArrayMaxSize(40) @IsString({ each: true }) @MaxLength(60, { each: true }) sharedAreas?: string[];
  @IsOptional() @IsString() @MaxLength(4000) description?: string | null;
  // Height of a single-building site, which gets its building straight away.
  @IsOptional() @IsInt() @Min(0) @Max(100) floorsAbove?: number;
  @IsOptional() @IsInt() @Min(0) @Max(10) basements?: number;
}
export class UpdateSiteDto extends PartialType(OmitType(CreateSiteDto, ['kind', 'floorsAbove', 'basements'] as const)) {
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdateFloorDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(60) label?: string;
  @IsOptional() @IsEnum(FloorUse) use?: FloorUse;
}

export class CreateUnitTypeDto {
  @IsString() @IsNotEmpty() @MaxLength(80) name: string;
  @IsEnum(UnitKind) kind: UnitKind;
  @IsOptional() @IsInt() @Min(0) @Max(20) bedrooms?: number | null;
  @IsOptional() @IsInt() @Min(0) @Max(20) bathrooms?: number | null;
  @IsOptional() @IsNumber() @Min(0) sizeM2?: number | null;
  @IsOptional() @IsNumber() @Min(0) plotAreaM2?: number | null;
  @IsOptional() @IsInt() @Min(1) @Max(10) storeys?: number | null;
  @IsOptional() @IsNumber() @Min(0) price?: number | null;
  @IsOptional() @IsString() @MaxLength(2000) description?: string | null;
}
export class UpdateUnitTypeDto extends PartialType(CreateUnitTypeDto) {}

export class CreateUnitDto {
  @IsString() @IsNotEmpty() @MaxLength(30) code: string;
  // Leave empty for a villa or row house.
  @IsOptional() @IsUUID() floorId?: string | null;
  @IsOptional() @IsUUID() unitTypeId?: string | null;
  // Taken from the type when there is one.
  @IsOptional() @IsEnum(UnitKind) kind?: UnitKind;
  @IsOptional() @IsInt() @Min(0) @Max(20) bedrooms?: number | null;
  @IsOptional() @IsInt() @Min(0) @Max(20) bathrooms?: number | null;
  @IsOptional() @IsNumber() @Min(0) sizeM2?: number | null;
  @IsOptional() @IsNumber() @Min(0) plotAreaM2?: number | null;
  @IsOptional() @IsNumber() @Min(0) price?: number | null;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string | null;
}
export class UpdateUnitDto extends PartialType(OmitType(CreateUnitDto, ['floorId'] as const)) {
  @IsOptional() @IsEnum(UnitStatus) status?: UnitStatus;
}

// Adds the same homes to a range of floors: door 1 gets the first type, door 2 the second...
export class GenerateApartmentsDto {
  @IsInt() fromFloor: number;
  @IsInt() toFloor: number;
  @IsArray() @ArrayNotEmpty() @ArrayMaxSize(40) @IsUUID(undefined, { each: true }) unitTypeIds: string[];
}
// Adds a run of villas or row houses: V-01, V-02...
export class GenerateHousesDto {
  @IsUUID() unitTypeId: string;
  @Transform(upper) @Matches(/^[A-Z0-9]{1,6}$/, { message: 'prefix can have up to 6 letters and numbers' }) prefix: string;
  @IsInt() @Min(1) from: number;
  @IsInt() @Min(1) @Max(500) count: number;
}

export class AddSiteMembersDto {
  @IsOptional() @IsArray() @ArrayMaxSize(200) @IsUUID(undefined, { each: true }) userIds?: string[];
  // Adds everyone in a sales team.
  @IsOptional() @IsUUID() teamId?: string;
}

export const UNIT_SORTS = ['code', '-code', 'price', '-price', 'sizeM2', '-sizeM2'];
export class UnitQueryDto extends PageQueryDto {
  @IsOptional() @IsUUID() siteId?: string;
  @IsOptional() @IsUUID() buildingId?: string;
  @IsOptional() @IsUUID() unitTypeId?: string;
  @IsOptional() @IsEnum(UnitStatus) status?: UnitStatus;
  @IsOptional() @IsEnum(UnitKind) kind?: UnitKind;
  @IsOptional() @Type(() => Number) @IsInt() bedrooms?: number;
  @IsOptional() @Type(() => Number) @IsNumber() minPrice?: number;
  @IsOptional() @Type(() => Number) @IsNumber() maxPrice?: number;
  @IsOptional() @IsIn(UNIT_SORTS) sort?: string;
}
