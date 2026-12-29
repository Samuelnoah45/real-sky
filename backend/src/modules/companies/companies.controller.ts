import { Body, Controller, Get, Patch } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { Repository } from 'typeorm';
import { ActivityService, diff } from '../activity/activity.service';
import { AuthUser } from '../access/auth-user';
import { CurrentUser, RequirePermission } from '../access/decorators';
import { Company } from './company.entity';

class CompanySettingsDto {
  @IsOptional() @IsIn(['am', 'en']) defaultLanguage?: 'am' | 'en';
  @IsOptional() @IsIn(['ethiopian', 'gregorian']) calendar?: 'ethiopian' | 'gregorian';
  @IsOptional() @IsString() currency?: string;
  @IsOptional() @IsInt() @Min(1) @Max(30) inviteExpiryDays?: number;
  @IsOptional() @IsInt() @Min(3) @Max(20) maxFailedLogins?: number;
  @IsOptional() @IsInt() @Min(1) @Max(1440) lockoutMinutes?: number;
  @IsOptional() @IsInt() @Min(1) @Max(90) staleLeadDays?: number;
  @IsOptional() @IsInt() @Min(0) @Max(365) reservationDays?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(999_999_999) reservationFee?: number;
}

class UpdateCompanyDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(120) name?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() city?: string;
  @IsOptional() @ValidateNested() @Type(() => CompanySettingsDto) settings?: CompanySettingsDto;
}

@Controller('company')
export class CompaniesController {
  constructor(@InjectRepository(Company) private readonly repo: Repository<Company>, private readonly activity: ActivityService) {}

  @Get()
  get(@CurrentUser() user: AuthUser) {
    return this.repo.findOneByOrFail({ id: user.companyId });
  }

  @Patch()
  @RequirePermission('company.manage')
  async update(@CurrentUser() user: AuthUser, @Body() dto: UpdateCompanyDto) {
    const company = await this.repo.findOneByOrFail({ id: user.companyId });
    const next = { ...dto, settings: { ...company.settings, ...(dto.settings ?? {}) } };
    const changes = diff(company, next as Partial<Company>);
    const saved = await this.repo.save(this.repo.merge(company, next as Partial<Company>));
    await this.activity.log(user, { action: 'company.updated', entityType: 'company', entityId: company.id, summary: 'Updated company settings', changes });
    return saved;
  }
}
