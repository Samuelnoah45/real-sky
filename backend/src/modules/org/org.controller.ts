import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { AuthUser } from '../access/auth-user';
import { CurrentUser, RequirePermission } from '../access/decorators';
import { CreateBranchDto, CreateTeamDto, UpdateBranchDto, UpdateTeamDto } from './dto/org.dto';
import { OrgService } from './org.service';

@Controller()
export class OrgController {
  constructor(private readonly service: OrgService) {}

  @Get('branches')
  @RequirePermission('branches.read')
  listBranches(@CurrentUser() user: AuthUser) {
    return this.service.listBranches(user);
  }

  @Get('branches/:id')
  @RequirePermission('branches.read')
  findBranch(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.findBranch(user.companyId, id);
  }

  @Post('branches')
  @RequirePermission('branches.manage')
  createBranch(@CurrentUser() user: AuthUser, @Body() dto: CreateBranchDto) {
    return this.service.createBranch(user, dto);
  }

  @Patch('branches/:id')
  @RequirePermission('branches.manage')
  updateBranch(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBranchDto) {
    return this.service.updateBranch(user, id, dto);
  }

  @Get('teams')
  @RequirePermission('teams.read')
  listTeams(@CurrentUser() user: AuthUser, @Query('branchId') branchId?: string) {
    return this.service.listTeams(user, branchId);
  }

  @Get('teams/:id')
  @RequirePermission('teams.read')
  findTeam(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.findTeam(user, id);
  }

  @Get('teams/:id/members')
  @RequirePermission('teams.read')
  members(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.teamMembers(user, id);
  }

  @Post('teams')
  @RequirePermission('teams.manage')
  createTeam(@CurrentUser() user: AuthUser, @Body() dto: CreateTeamDto) {
    return this.service.createTeam(user, dto);
  }

  @Patch('teams/:id')
  @RequirePermission('teams.manage')
  updateTeam(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTeamDto) {
    return this.service.updateTeam(user, id, dto);
  }
}
