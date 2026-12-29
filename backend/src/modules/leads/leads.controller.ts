import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { AssignDto } from '../../common/assign.dto';
import { PageQueryDto } from '../../common/pagination';
import { AuthUser } from '../access/auth-user';
import { CurrentUser, RequirePermission } from '../access/decorators';
import { CustomerTrackingService } from './customer-tracking.service';
import { ChangeStageDto, CreateLeadDto, LeadQueryDto, LogActivityDto, ReportQueryDto, UpdateLeadDto } from './dto/tracking.dto';
import { LeadReportsService } from './lead-reports.service';
import { LeadsService } from './leads.service';

class AssignLeadDto extends AssignDto {
  @IsOptional() @IsString() @MaxLength(4000) note?: string;
}

const Id = () => Param('id', ParseUUIDPipe);

@Controller()
export class LeadsController {
  constructor(
    private readonly service: LeadsService,
    private readonly tracking: CustomerTrackingService,
    private readonly reports: LeadReportsService,
  ) {}

  @Get('leads')
  @RequirePermission('leads.read')
  list(@CurrentUser() user: AuthUser, @Query() query: LeadQueryDto) {
    return this.service.list(user, query);
  }

  @Get('leads/board')
  @RequirePermission('leads.read')
  board(@CurrentUser() user: AuthUser, @Query() query: LeadQueryDto) {
    return this.service.board(user, query);
  }

  @Get('leads/summary')
  @RequirePermission('leads.read')
  summary(@CurrentUser() user: AuthUser, @Query() query: LeadQueryDto) {
    return this.service.summary(user, query);
  }

  @Get('reports/leads')
  @RequirePermission('leads.read')
  report(@CurrentUser() user: AuthUser, @Query() query: ReportQueryDto) {
    return this.reports.report(user, query);
  }

  @Get('leads/:id')
  @RequirePermission('leads.read')
  view(@CurrentUser() user: AuthUser, @Id() id: string) {
    return this.tracking.leadPlan(user, id);
  }

  @Post('leads')
  @RequirePermission('leads.create')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateLeadDto) {
    return this.service.create(user, dto);
  }

  @Patch('leads/:id')
  @RequirePermission('leads.update')
  update(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: UpdateLeadDto) {
    return this.service.update(user, id, dto);
  }

  @Patch('leads/:id/stage')
  @RequirePermission('leads.update')
  changeStage(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: ChangeStageDto) {
    return this.service.changeStage(user, id, dto);
  }

  @Post('leads/:id/assign')
  @HttpCode(200)
  @RequirePermission('leads.assign')
  assign(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: AssignLeadDto) {
    return this.service.assign(user, id, dto.userId, dto.note);
  }

  @Delete('leads/:id')
  @HttpCode(204)
  @RequirePermission('leads.delete')
  remove(@CurrentUser() user: AuthUser, @Id() id: string) {
    return this.service.remove(user, id);
  }

  @Get('leads/:id/activities')
  @RequirePermission('leads.read')
  activities(@CurrentUser() user: AuthUser, @Id() id: string, @Query() query: PageQueryDto) {
    return this.tracking.leadTimeline(user, id, query);
  }

  @Post('leads/:id/activities')
  @RequirePermission('leads.update')
  log(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: LogActivityDto) {
    return this.service.log(user, id, dto);
  }

  @Get('customers/:id/overview')
  @RequirePermission('customers.read')
  overview(@CurrentUser() user: AuthUser, @Id() id: string) {
    return this.tracking.overview(user, id);
  }

  @Get('customers/:id/timeline')
  @RequirePermission('customers.read')
  timeline(@CurrentUser() user: AuthUser, @Id() id: string, @Query() query: PageQueryDto) {
    return this.tracking.timeline(user, id, query);
  }
}
