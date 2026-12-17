import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { AuthUser } from '../access/auth-user';
import { CurrentUser, RequirePermission } from '../access/decorators';
import { CreateRoleDto, UpdateRoleDto } from './dto/role.dto';
import { RolesService } from './roles.service';

@Controller('roles')
export class RolesController {
  constructor(private readonly service: RolesService) {}

  // The permission catalogue and scopes, for building the role editor.
  @Get('permissions')
  catalogue() {
    return this.service.catalogue();
  }

  @Get()
  @RequirePermission('roles.read')
  list(@CurrentUser() user: AuthUser) {
    return this.service.list(user);
  }

  @Get(':id')
  @RequirePermission('roles.read')
  findOne(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.findOne(user, id);
  }

  @Post()
  @RequirePermission('roles.manage')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateRoleDto) {
    return this.service.create(user, dto);
  }

  @Patch(':id')
  @RequirePermission('roles.manage')
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateRoleDto) {
    return this.service.update(user, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('roles.manage')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.remove(user, id);
  }
}
