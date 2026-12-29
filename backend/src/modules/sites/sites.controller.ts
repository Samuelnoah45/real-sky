import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { AuthUser } from '../access/auth-user';
import { CurrentUser, RequirePermission } from '../access/decorators';
import {
  AddSiteMembersDto,
  CreateBuildingDto,
  CreateSiteDto,
  CreateUnitDto,
  CreateUnitTypeDto,
  GenerateApartmentsDto,
  GenerateHousesDto,
  UnitQueryDto,
  UpdateBuildingDto,
  UpdateFloorDto,
  UpdateSiteDto,
  UpdateUnitDto,
  UpdateUnitTypeDto,
} from './dto/site.dto';
import { SitesService } from './sites.service';
import { UnitsService } from './units.service';

const Id = () => Param('id', ParseUUIDPipe);

@Controller()
export class SitesController {
  constructor(
    private readonly sites: SitesService,
    private readonly units: UnitsService,
  ) {}

  @Get('sites')
  @RequirePermission('sites.read')
  list(@CurrentUser() user: AuthUser) {
    return this.sites.list(user);
  }

  @Get('sites/:id')
  @RequirePermission('sites.read')
  detail(@CurrentUser() user: AuthUser, @Id() id: string) {
    return this.sites.detail(user, id);
  }

  @Get('sites/:id/inventory')
  @RequirePermission('sites.read')
  inventory(@CurrentUser() user: AuthUser, @Id() id: string) {
    return this.units.inventory(user, id);
  }

  @Post('sites')
  @RequirePermission('sites.manage')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateSiteDto) {
    return this.sites.create(user, dto);
  }

  @Patch('sites/:id')
  @RequirePermission('sites.manage')
  update(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: UpdateSiteDto) {
    return this.sites.update(user, id, dto);
  }

  // ---- Salespeople ----

  @Post('sites/:id/members')
  @RequirePermission('sites.read', 'users.update')
  addMembers(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: AddSiteMembersDto) {
    return this.sites.addMembers(user, id, dto);
  }

  @Delete('sites/:id/members/:userId')
  @RequirePermission('sites.read', 'users.update')
  removeMember(@CurrentUser() user: AuthUser, @Id() id: string, @Param('userId', ParseUUIDPipe) userId: string) {
    return this.sites.removeMember(user, id, userId);
  }

  // ---- Buildings, floors and home types ----

  @Post('sites/:id/buildings')
  @RequirePermission('sites.manage')
  addBuilding(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: CreateBuildingDto) {
    return this.sites.addBuilding(user, id, dto);
  }

  @Patch('buildings/:id')
  @RequirePermission('sites.manage')
  updateBuilding(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: UpdateBuildingDto) {
    return this.sites.updateBuilding(user, id, dto);
  }

  @Delete('buildings/:id')
  @RequirePermission('sites.manage')
  removeBuilding(@CurrentUser() user: AuthUser, @Id() id: string) {
    return this.sites.removeBuilding(user, id);
  }

  @Patch('floors/:id')
  @RequirePermission('sites.manage')
  updateFloor(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: UpdateFloorDto) {
    return this.sites.updateFloor(user, id, dto);
  }

  @Post('sites/:id/unit-types')
  @RequirePermission('sites.manage')
  addType(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: CreateUnitTypeDto) {
    return this.sites.addType(user, id, dto);
  }

  @Patch('unit-types/:id')
  @RequirePermission('sites.manage')
  updateType(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: UpdateUnitTypeDto) {
    return this.sites.updateType(user, id, dto);
  }

  @Delete('unit-types/:id')
  @RequirePermission('sites.manage')
  removeType(@CurrentUser() user: AuthUser, @Id() id: string) {
    return this.sites.removeType(user, id);
  }

  // ---- Homes ----

  @Get('units')
  @RequirePermission('sites.read')
  listUnits(@CurrentUser() user: AuthUser, @Query() query: UnitQueryDto) {
    return this.units.list(user, query);
  }

  @Get('units/:id')
  @RequirePermission('sites.read')
  unit(@CurrentUser() user: AuthUser, @Id() id: string) {
    return this.units.view(user, id);
  }

  @Post('sites/:id/units')
  @RequirePermission('sites.manage')
  createUnit(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: CreateUnitDto) {
    return this.units.create(user, id, dto);
  }

  @Post('sites/:id/houses')
  @RequirePermission('sites.manage')
  generateHouses(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: GenerateHousesDto) {
    return this.units.generateHouses(user, id, dto);
  }

  @Post('buildings/:id/units')
  @RequirePermission('sites.manage')
  generateApartments(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: GenerateApartmentsDto) {
    return this.units.generateApartments(user, id, dto);
  }

  @Patch('units/:id')
  @RequirePermission('sites.manage')
  updateUnit(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: UpdateUnitDto) {
    return this.units.update(user, id, dto);
  }

  @Delete('units/:id')
  @HttpCode(204)
  @RequirePermission('sites.manage')
  removeUnit(@CurrentUser() user: AuthUser, @Id() id: string) {
    return this.units.remove(user, id);
  }
}
