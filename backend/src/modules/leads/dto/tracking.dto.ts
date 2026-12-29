import { PartialType, PickType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PageQueryDto } from '../../../common/pagination';
import { ActivityType, ContactDirection, ContactOutcome, MANUAL_TYPES } from '../customer-activity.entity';
import { FollowUpStatus, FollowUpType } from '../follow-up.entity';
import { LeadPriority, LeadSource } from '../lead.entity';
import { LeadStage, LostReason } from '../pipeline';
import { VisitKind, VisitStatus } from '../visit.entity';

// ---------- shared ----------

class PlaceDto {
  @IsOptional() @IsUUID() siteId?: string | null;
  @IsOptional() @IsUUID() buildingId?: string | null;
  @IsOptional() @IsUUID() unitId?: string | null;
}

// A follow-up planned as part of another step: adding a lead, finishing a call, closing a visit.
export class NextFollowUpDto {
  @IsISO8601() dueAt: string;
  @IsOptional() @IsEnum(FollowUpType) type?: FollowUpType;
  @IsOptional() @IsString() @MaxLength(160) title?: string;
  @IsOptional() @IsString() @MaxLength(4000) notes?: string;
}

// ---------- leads ----------

class NewCustomerDto {
  @IsString() @IsNotEmpty() @MaxLength(120) fullName: string;
  @IsOptional() @IsString() @MaxLength(40) phone?: string;
  @IsOptional() @IsEmail() email?: string;
}

class LeadFieldsDto extends PlaceDto {
  @IsOptional() @IsEnum(LeadSource) source?: LeadSource;
  @IsOptional() @IsEnum(LeadPriority) priority?: LeadPriority;
  @IsOptional() @IsNumber() @Min(0) @Max(999_999_999_999) budget?: number | null;
  @IsOptional() @IsInt() @Min(0) @Max(20) bedrooms?: number | null;
  @IsOptional() @IsString() @MaxLength(160) preferredArea?: string | null;
  @IsOptional() @IsString() @MaxLength(4000) requirements?: string | null;
  @IsOptional() @IsString() @MaxLength(120) referredBy?: string | null;
  @IsOptional() @IsDateString() expectedCloseOn?: string | null;
  // The salesperson who brought the customer in. Only someone who can assign leads can change it.
  @IsOptional() @IsUUID() broughtInById?: string | null;
}

export class CreateLeadDto extends LeadFieldsDto {
  // Either an existing customer...
  @IsOptional() @IsUUID() customerId?: string;
  // ...or a new one. A phone number the company already has reuses that customer.
  @IsOptional() @ValidateNested() @Type(() => NewCustomerDto) customer?: NewCustomerDto;
  // Give the lead to someone else straight away. Needs leads.assign.
  @IsOptional() @IsUUID() ownerUserId?: string;
  // Someone already spoke with the customer. True by default when a salesperson found them.
  @IsOptional() @IsBoolean() contacted?: boolean;
  @IsOptional() @IsString() @MaxLength(4000) note?: string;
  @IsOptional() @ValidateNested() @Type(() => NextFollowUpDto) nextFollowUp?: NextFollowUpDto;
}
export class UpdateLeadDto extends LeadFieldsDto {}

export class ChangeStageDto {
  @IsEnum(LeadStage) stage: LeadStage;
  // Can be picked in the same step when moving to Reserved.
  @IsOptional() @IsUUID() unitId?: string;
  @IsOptional() @IsEnum(LostReason) lostReason?: LostReason;
  @IsOptional() @IsString() @MaxLength(4000) note?: string;
}

export const ATTENTION = ['overdue', 'no_next_step', 'uncontacted', 'quiet'] as const;
export type Attention = (typeof ATTENTION)[number];
export const LEAD_SORTS = ['lastActivityAt', '-lastActivityAt', 'createdAt', '-createdAt', 'budget', '-budget', 'expectedCloseOn', '-expectedCloseOn'];

export class LeadQueryDto extends PageQueryDto {
  // Comma-separated stages.
  @IsOptional() @IsString() stage?: string;
  @IsOptional() @IsIn(['open', 'closed', 'all']) state?: 'open' | 'closed' | 'all';
  @IsOptional() @IsEnum(LeadSource) source?: LeadSource;
  @IsOptional() @IsEnum(LeadPriority) priority?: LeadPriority;
  @IsOptional() @IsIn(ATTENTION) attention?: Attention;
  @IsOptional() @IsUUID() ownerUserId?: string;
  @IsOptional() @IsUUID() broughtInById?: string;
  @IsOptional() @IsUUID() teamId?: string;
  @IsOptional() @IsUUID() branchId?: string;
  @IsOptional() @IsUUID() siteId?: string;
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsIn(LEAD_SORTS) sort?: string;
}

export class LogActivityDto {
  @IsIn(MANUAL_TYPES) type: ActivityType;
  @IsString() @IsNotEmpty() @MaxLength(4000) body: string;
  @IsOptional() @IsEnum(ContactDirection) direction?: ContactDirection;
  @IsOptional() @IsEnum(ContactOutcome) outcome?: ContactOutcome;
  // When it happened, if not now.
  @IsOptional() @IsISO8601() occurredAt?: string;
  @IsOptional() @ValidateNested() @Type(() => NextFollowUpDto) nextFollowUp?: NextFollowUpDto;
}

export class ReportQueryDto {
  @IsOptional() @IsISO8601() from?: string;
  @IsOptional() @IsISO8601() to?: string;
  @IsOptional() @IsUUID() siteId?: string;
  @IsOptional() @IsUUID() branchId?: string;
  @IsOptional() @IsUUID() teamId?: string;
}

// ---------- follow-ups ----------

export class CreateFollowUpDto extends NextFollowUpDto {
  // One of the two. A lead brings its customer.
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsUUID() leadId?: string;
  @IsOptional() @IsBoolean() important?: boolean;
  // Who has to do it. You by default.
  @IsOptional() @IsUUID() ownerUserId?: string;
}
export class UpdateFollowUpDto extends PartialType(PickType(CreateFollowUpDto, ['dueAt', 'type', 'title', 'notes', 'important', 'ownerUserId'] as const)) {}

export class CompleteFollowUpDto {
  @IsOptional() @IsString() @MaxLength(4000) result?: string;
  @IsOptional() @IsEnum(ContactOutcome) outcome?: ContactOutcome;
  @IsOptional() @ValidateNested() @Type(() => NextFollowUpDto) nextFollowUp?: NextFollowUpDto;
}
export class ReasonDto {
  @IsOptional() @IsString() @MaxLength(4000) reason?: string;
}

export const FOLLOW_UP_VIEWS = ['overdue', 'today', 'upcoming', 'open', 'done', 'all'] as const;
export class FollowUpQueryDto extends PageQueryDto {
  @IsOptional() @IsIn(FOLLOW_UP_VIEWS) view?: (typeof FOLLOW_UP_VIEWS)[number];
  @IsOptional() @IsEnum(FollowUpStatus) status?: FollowUpStatus;
  @IsOptional() @IsEnum(FollowUpType) type?: FollowUpType;
  @IsOptional() @IsUUID() ownerUserId?: string;
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsUUID() leadId?: string;
}

// ---------- visits ----------

class VisitResultFieldsDto {
  @IsOptional() @IsInt() @Min(1) @Max(5) interest?: number;
  @IsOptional() @IsString() @MaxLength(4000) feedback?: string;
  @IsOptional() @IsInt() @Min(1) @Max(100) partySize?: number;
}

export class CreateVisitDto extends PlaceDto {
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsUUID() leadId?: string;
  @IsISO8601() scheduledAt: string;
  @IsOptional() @IsEnum(VisitKind) kind?: VisitKind;
  @IsOptional() @IsInt() @Min(5) @Max(1440) durationMinutes?: number;
  @IsOptional() @IsString() @MaxLength(200) meetingPoint?: string | null;
  @IsOptional() @IsString() @MaxLength(4000) notes?: string | null;
  @IsOptional() @IsUUID() ownerUserId?: string;
  // Book it even though the salesperson has another visit then.
  @IsOptional() @IsBoolean() allowClash?: boolean;
  // The visit already took place: record it as completed, with its result.
  @IsOptional() @IsBoolean() happened?: boolean;
  @IsOptional() @IsInt() @Min(1) @Max(5) interest?: number;
  @IsOptional() @IsString() @MaxLength(4000) feedback?: string;
  @IsOptional() @IsInt() @Min(1) @Max(100) partySize?: number;
  @IsOptional() @ValidateNested() @Type(() => NextFollowUpDto) nextFollowUp?: NextFollowUpDto;
}
export class UpdateVisitDto extends PartialType(
  PickType(CreateVisitDto, ['scheduledAt', 'kind', 'durationMinutes', 'meetingPoint', 'notes', 'ownerUserId', 'allowClash', 'siteId', 'buildingId', 'unitId'] as const),
) {}

export class CompleteVisitDto extends VisitResultFieldsDto {
  @IsOptional() @ValidateNested() @Type(() => NextFollowUpDto) nextFollowUp?: NextFollowUpDto;
}
export class CloseVisitDto extends ReasonDto {
  @IsOptional() @ValidateNested() @Type(() => NextFollowUpDto) nextFollowUp?: NextFollowUpDto;
}

export const VISIT_VIEWS = ['today', 'upcoming', 'unreported', 'past', 'all'] as const;
export class VisitQueryDto extends PageQueryDto {
  // "unreported": the time has passed and no one said how it went.
  @IsOptional() @IsIn(VISIT_VIEWS) view?: (typeof VISIT_VIEWS)[number];
  @IsOptional() @IsEnum(VisitStatus) status?: VisitStatus;
  @IsOptional() @IsUUID() ownerUserId?: string;
  @IsOptional() @IsUUID() siteId?: string;
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsUUID() leadId?: string;
  @IsOptional() @IsISO8601() from?: string;
  @IsOptional() @IsISO8601() to?: string;
}
