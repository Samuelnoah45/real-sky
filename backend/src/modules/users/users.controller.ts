import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { PageQueryDto } from '../../common/pagination';
import { AuthUser } from '../access/auth-user';
import { CurrentUser, RequirePermission } from '../access/decorators';
import { ChangeRoleDto, DeactivateUserDto, InviteUserDto, StatusChangeDto, TransferRecordsDto, UpdateUserDto, UserQueryDto } from './dto/user.dto';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly service: UsersService) {}

  @Get()
  @RequirePermission('users.read')
  list(@CurrentUser() user: AuthUser, @Query() query: UserQueryDto) {
    return this.service.list(user, query);
  }

  @Get('summary')
  @RequirePermission('users.read')
  summary(@CurrentUser() user: AuthUser) {
    return this.service.summary(user);
  }

  @Get(':id')
  @RequirePermission('users.read')
  findOne(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.detail(user, id);
  }

  @Get(':id/activity')
  @RequirePermission('users.read', 'activity.read')
  activity(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Query() query: PageQueryDto) {
    return this.service.userActivity(user, id, query);
  }

  @Post('invite')
  @RequirePermission('users.invite')
  invite(@CurrentUser() user: AuthUser, @Body() dto: InviteUserDto) {
    return this.service.invite(user, dto);
  }

  @Post(':id/invitation')
  @RequirePermission('users.invite')
  resendInvitation(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.resendInvitation(user, id);
  }

  @Delete(':id/invitation')
  @HttpCode(204)
  @RequirePermission('users.invite')
  revokeInvitation(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.revokeInvitation(user, id);
  }

  @Patch(':id')
  @RequirePermission('users.update')
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateUserDto) {
    return this.service.update(user, id, dto);
  }

  @Patch(':id/role')
  @RequirePermission('users.assign_role')
  changeRole(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ChangeRoleDto) {
    return this.service.changeRole(user, id, dto);
  }

  @Post(':id/suspend')
  @HttpCode(200)
  @RequirePermission('users.suspend')
  suspend(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: StatusChangeDto) {
    return this.service.suspend(user, id, dto);
  }

  @Post(':id/reactivate')
  @HttpCode(200)
  @RequirePermission('users.suspend')
  reactivate(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.reactivate(user, id);
  }

  @Post(':id/deactivate')
  @HttpCode(200)
  @RequirePermission('users.suspend')
  deactivate(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DeactivateUserDto) {
    return this.service.deactivate(user, id, dto);
  }

  @Post(':id/unlock')
  @HttpCode(200)
  @RequirePermission('users.suspend')
  unlock(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.unlock(user, id);
  }

  @Post(':id/password-reset')
  @RequirePermission('users.reset_password')
  passwordReset(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.createPasswordReset(user, id);
  }

  @Get(':id/sessions')
  @RequirePermission('users.manage_sessions')
  sessions(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.sessions(user, id);
  }

  @Delete(':id/sessions')
  @RequirePermission('users.manage_sessions')
  revokeAll(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.revokeSessions(user, id);
  }

  @Delete(':id/sessions/:sessionId')
  @RequirePermission('users.manage_sessions')
  revokeOne(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
  ) {
    return this.service.revokeSessions(user, id, sessionId);
  }

  @Post(':id/transfer')
  @HttpCode(200)
  @RequirePermission('users.transfer')
  transfer(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TransferRecordsDto) {
    return this.service.transfer(user, id, dto);
  }
}
