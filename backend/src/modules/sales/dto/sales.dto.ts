import { PartialType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsEnum, IsIn, IsInt, IsISO8601, IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateIf, ValidateNested,
} from 'class-validator';
import { PageQueryDto } from '../../../common/pagination';
import { LostReason } from '../../leads/pipeline';
import { PaymentMethod, PaymentStatus } from '../payment.entity';
import { ReservationStatus } from '../reservation.entity';
import { SaleStatus } from '../sale.entity';
import { StageTrigger } from '../schedule';

const MAX_MONEY = 999_999_999_999;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_ONLY = { message: '$property must be a date like 2026-12-29' };

// ---------- payment plans ----------

export class PlanStageDto {
  @IsString() @IsNotEmpty() @MaxLength(120) label: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(100) percent: number;
  @IsEnum(StageTrigger) trigger: StageTrigger;
  @IsOptional() @IsInt() @Min(1) @Max(1200) after?: number | null;
  @IsOptional() @IsIn(['days', 'months']) unit?: 'days' | 'months' | null;
  @IsOptional() @IsDateString() @Matches(DAY, DAY_ONLY) date?: string | null;
  @IsOptional() @IsString() @MaxLength(120) milestone?: string | null;
}

export class CreatePlanDto {
  @IsString() @IsNotEmpty() @MaxLength(120) name: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string | null;
  // Leave out to offer the plan at every site.
  @IsOptional() @IsUUID() siteId?: string | null;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(120) @ValidateNested({ each: true }) @Type(() => PlanStageDto) stages: PlanStageDto[];
  @IsOptional() @IsBoolean() isActive?: boolean;
}
export class UpdatePlanDto extends PartialType(CreatePlanDto) {}

export class PreviewDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(120) @ValidateNested({ each: true }) @Type(() => PlanStageDto) stages: PlanStageDto[];
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(1) @Max(MAX_MONEY) price: number;
  @IsDateString() @Matches(DAY, DAY_ONLY) signedOn: string;
}

export class MilestoneReachedDto {
  @IsUUID() siteId: string;
  // Leave out for homes that stand on their own.
  @IsOptional() @IsUUID() buildingId?: string | null;
  @IsString() @IsNotEmpty() @MaxLength(120) milestone: string;
  // The day buyers have to pay by.
  @IsDateString() @Matches(DAY, DAY_ONLY) dueOn: string;
}

// ---------- reservations ----------

export class CreateReservationDto {
  @IsUUID() leadId: string;
  @IsUUID() unitId: string;
  @IsOptional() @IsString() @MaxLength(4000) notes?: string;
  // The company's own time and fee apply unless a manager sets others.
  @IsOptional() @IsISO8601() expiresAt?: string | null;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(MAX_MONEY) feeAmount?: number;
}
export class UpdateReservationDto {
  // null holds the home with no time limit.
  @IsOptional() @IsISO8601() expiresAt?: string | null;
  @ValidateIf((o) => o.feeAmount !== undefined) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(MAX_MONEY) feeAmount?: number;
  @IsOptional() @IsString() @MaxLength(4000) notes?: string | null;
}
export class EndDealDto {
  @IsString() @IsNotEmpty() @MaxLength(4000) reason: string;
  // Marks the lead as lost too. Without it the lead stays open, to sell them another home.
  @IsOptional() @IsEnum(LostReason) lostReason?: LostReason;
}
export class ReservationQueryDto extends PageQueryDto {
  @IsOptional() @IsEnum(ReservationStatus) status?: ReservationStatus;
  @IsOptional() @IsUUID() siteId?: string;
  @IsOptional() @IsUUID() ownerUserId?: string;
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsUUID() leadId?: string;
}

// ---------- sales ----------

export class CreateSaleDto {
  @IsUUID() leadId: string;
  // The lead's own home when left out.
  @IsOptional() @IsUUID() unitId?: string;
  // One of the company's plans, or stages made for this buyer.
  @IsOptional() @IsUUID() paymentPlanId?: string;
  @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(120) @ValidateNested({ each: true }) @Type(() => PlanStageDto) stages?: PlanStageDto[];
  // The list price when left out.
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(1) @Max(MAX_MONEY) finalPrice?: number;
  @IsOptional() @IsDateString() @Matches(DAY, DAY_ONLY) signedOn?: string;
  @IsOptional() @IsString() @MaxLength(80) contractNumber?: string;
  @IsOptional() @IsString() @MaxLength(4000) notes?: string;
}
export class UpdateSaleDto {
  @IsOptional() @IsString() @MaxLength(80) contractNumber?: string | null;
  @IsOptional() @IsString() @MaxLength(4000) notes?: string | null;
}
export class HandOverDto {
  // null takes back a hand-over recorded by mistake.
  @ValidateIf((o) => o.handedOverOn !== null) @IsDateString() @Matches(DAY, DAY_ONLY) handedOverOn: string | null;
}
class ScheduleRowDto {
  @IsString() @IsNotEmpty() @MaxLength(120) label: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(MAX_MONEY) amount: number;
  // One of the two: a date, or the building stage it waits for.
  @IsOptional() @IsDateString() @Matches(DAY, DAY_ONLY) dueOn?: string | null;
  @IsOptional() @IsString() @MaxLength(120) milestone?: string | null;
}
export class ChangeScheduleDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(120) @ValidateNested({ each: true }) @Type(() => ScheduleRowDto) installments: ScheduleRowDto[];
  @IsString() @IsNotEmpty() @MaxLength(4000) reason: string;
}

export const SALE_VIEWS = ['running', 'overdue', 'completed', 'cancelled', 'all'] as const;
export class SaleQueryDto extends PageQueryDto {
  @IsOptional() @IsIn(SALE_VIEWS) view?: (typeof SALE_VIEWS)[number];
  @IsOptional() @IsEnum(SaleStatus) status?: SaleStatus;
  @IsOptional() @IsUUID() siteId?: string;
  @IsOptional() @IsUUID() ownerUserId?: string;
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsUUID() leadId?: string;
}

export const DUE_VIEWS = ['overdue', 'soon', 'waiting', 'unpaid'] as const;
export class InstallmentQueryDto extends PageQueryDto {
  // "soon": due in the next 30 days. "waiting": no date until a building stage is reached.
  @IsOptional() @IsIn(DUE_VIEWS) view?: (typeof DUE_VIEWS)[number];
  @IsOptional() @IsUUID() siteId?: string;
  @IsOptional() @IsUUID() ownerUserId?: string;
}

// ---------- payments ----------

// Sent as a form with the receipt file, so numbers arrive as text.
class PaymentFieldsDto {
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(MAX_MONEY) amount: number;
  @IsEnum(PaymentMethod) method: PaymentMethod;
  @IsDateString() @Matches(DAY, DAY_ONLY) paidOn: string;
  @IsOptional() @IsString() @MaxLength(80) bank?: string;
  @IsOptional() @IsString() @MaxLength(80) reference?: string;
  @IsOptional() @IsString() @MaxLength(2000) note?: string;
}
export class RecordPaymentDto extends PaymentFieldsDto {
  // One of the two.
  @IsOptional() @IsUUID() saleId?: string;
  @IsOptional() @IsUUID() reservationId?: string;
}
export class ResubmitPaymentDto extends PartialType(PaymentFieldsDto) {}

export class PaymentReasonDto {
  @IsString() @IsNotEmpty() @MaxLength(2000) reason: string;
}

export class PaymentQueryDto extends PageQueryDto {
  @IsOptional() @IsEnum(PaymentStatus) status?: PaymentStatus;
  @IsOptional() @IsEnum(PaymentMethod) method?: PaymentMethod;
  @IsOptional() @IsUUID() saleId?: string;
  @IsOptional() @IsUUID() reservationId?: string;
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsUUID() siteId?: string;
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
}
