import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { AuthUser } from '../access/auth-user';
import { CurrentUser } from '../access/decorators';
import { ChangePasswordDto, UpdateProfileDto } from '../auth/dto/auth.dto';
import { MeService } from './me.service';
import { UsersService } from './users.service';

// The signed-in user's own account. No permission needed beyond being signed in.
@Controller('me')
export class MeController {
  constructor(private readonly me: MeService, private readonly users: UsersService) {}

  @Get()
  profile(@CurrentUser() user: AuthUser) {
    return this.me.profile(user);
  }

  @Patch()
  update(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto) {
    return this.me.update(user, dto);
  }

  @Post('password')
  @HttpCode(200)
  changePassword(@CurrentUser() user: AuthUser, @Body() dto: ChangePasswordDto) {
    return this.me.changePassword(user, dto);
  }

  @Get('sessions')
  sessions(@CurrentUser() user: AuthUser) {
    return this.users.sessions(user, user.id);
  }

  // Signs out every other device.
  @Delete('sessions')
  revokeOthers(@CurrentUser() user: AuthUser) {
    return this.users.revokeSessions(user, user.id);
  }

  @Delete('sessions/:sessionId')
  revokeOne(@CurrentUser() user: AuthUser, @Param('sessionId', ParseUUIDPipe) sessionId: string) {
    return this.users.revokeSessions(user, user.id, sessionId);
  }
}
