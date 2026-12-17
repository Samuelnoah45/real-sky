import { Controller, Get, Query } from '@nestjs/common';
import { AuthUser } from '../access/auth-user';
import { CurrentUser, RequirePermission } from '../access/decorators';
import { ActivityQueryDto } from './activity-query.dto';
import { ActivityService } from './activity.service';

@Controller('activity')
export class ActivityController {
  constructor(private readonly service: ActivityService) {}

  @Get()
  @RequirePermission('activity.read')
  list(@CurrentUser() user: AuthUser, @Query() query: ActivityQueryDto) {
    return this.service.list(user, query);
  }
}
