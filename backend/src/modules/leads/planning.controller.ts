import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { AuthUser } from '../access/auth-user';
import { CurrentUser, RequirePermission } from '../access/decorators';
import {
  CloseVisitDto,
  CompleteFollowUpDto,
  CompleteVisitDto,
  CreateFollowUpDto,
  CreateVisitDto,
  FollowUpQueryDto,
  ReasonDto,
  UpdateFollowUpDto,
  UpdateVisitDto,
  VisitQueryDto,
} from './dto/tracking.dto';
import { FollowUpsService } from './follow-ups.service';
import { VisitsService } from './visits.service';

const Id = () => Param('id', ParseUUIDPipe);

@Controller('follow-ups')
export class FollowUpsController {
  constructor(private readonly service: FollowUpsService) {}

  @Get()
  @RequirePermission('follow_ups.read')
  list(@CurrentUser() user: AuthUser, @Query() query: FollowUpQueryDto) {
    return this.service.list(user, query);
  }

  @Get('summary')
  @RequirePermission('follow_ups.read')
  summary(@CurrentUser() user: AuthUser, @Query() query: FollowUpQueryDto) {
    return this.service.summary(user, query.ownerUserId);
  }

  @Get(':id')
  @RequirePermission('follow_ups.read')
  view(@CurrentUser() user: AuthUser, @Id() id: string) {
    return this.service.view(user, id);
  }

  @Post()
  @RequirePermission('follow_ups.manage')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateFollowUpDto) {
    return this.service.create(user, dto);
  }

  @Patch(':id')
  @RequirePermission('follow_ups.manage')
  update(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: UpdateFollowUpDto) {
    return this.service.update(user, id, dto);
  }

  @Post(':id/complete')
  @HttpCode(200)
  @RequirePermission('follow_ups.manage')
  complete(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: CompleteFollowUpDto) {
    return this.service.complete(user, id, dto);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @RequirePermission('follow_ups.manage')
  cancel(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: ReasonDto) {
    return this.service.cancel(user, id, dto.reason);
  }
}

@Controller('visits')
export class VisitsController {
  constructor(private readonly service: VisitsService) {}

  @Get()
  @RequirePermission('visits.read')
  list(@CurrentUser() user: AuthUser, @Query() query: VisitQueryDto) {
    return this.service.list(user, query);
  }

  @Get('summary')
  @RequirePermission('visits.read')
  summary(@CurrentUser() user: AuthUser, @Query() query: VisitQueryDto) {
    return this.service.summary(user, query.ownerUserId);
  }

  @Get(':id')
  @RequirePermission('visits.read')
  view(@CurrentUser() user: AuthUser, @Id() id: string) {
    return this.service.view(user, id);
  }

  @Post()
  @RequirePermission('visits.manage')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateVisitDto) {
    return this.service.create(user, dto);
  }

  @Patch(':id')
  @RequirePermission('visits.manage')
  update(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: UpdateVisitDto) {
    return this.service.update(user, id, dto);
  }

  @Post(':id/complete')
  @HttpCode(200)
  @RequirePermission('visits.manage')
  complete(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: CompleteVisitDto) {
    return this.service.complete(user, id, dto);
  }

  @Post(':id/no-show')
  @HttpCode(200)
  @RequirePermission('visits.manage')
  noShow(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: CloseVisitDto) {
    return this.service.noShow(user, id, dto);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @RequirePermission('visits.manage')
  cancel(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: CloseVisitDto) {
    return this.service.cancel(user, id, dto);
  }
}
