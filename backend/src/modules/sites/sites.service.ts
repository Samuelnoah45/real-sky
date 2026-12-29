import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Not, Repository } from 'typeorm';
import { isUniqueViolation, withoutNulls } from '../../common/db';
import { ActivityService, diff } from '../activity/activity.service';
import { AuthUser } from '../access/auth-user';
import { applyScope, assertInScope, USER_FIELDS } from '../access/scope';
import { User, UserStatus } from '../users/user.entity';
import { Building } from './building.entity';
import { AddSiteMembersDto, CreateBuildingDto, CreateSiteDto, CreateUnitTypeDto, UpdateBuildingDto, UpdateFloorDto, UpdateSiteDto, UpdateUnitTypeDto } from './dto/site.dto';
import { Floor, FloorUse } from './floor.entity';
import { SiteMember } from './site-member.entity';
import { Site, SiteKind } from './site.entity';
import { floorLabel, heightLabel } from './unit-codes';
import { UnitType } from './unit-type.entity';
import { Unit, UnitStatus } from './unit.entity';

export interface Place {
  siteId: string | null;
  buildingId: string | null;
  unitId: string | null;
}
export type PlaceChange = Partial<Place>;
const NOWHERE: Place = { siteId: null, buildingId: null, unitId: null };

type StatusCounts = Record<UnitStatus, number>;
const noUnits = (): StatusCounts => ({ available: 0, reserved: 0, sold: 0, blocked: 0 });

// Sites and what stands on them: buildings with floors, home types, and the people who sell there.
// The homes themselves are in UnitsService.
@Injectable()
export class SitesService {
  constructor(
    @InjectRepository(Site) private readonly sites: Repository<Site>,
    @InjectRepository(Building) private readonly buildings: Repository<Building>,
    @InjectRepository(Floor) private readonly floors: Repository<Floor>,
    @InjectRepository(UnitType) private readonly types: Repository<UnitType>,
    @InjectRepository(Unit) private readonly units: Repository<Unit>,
    @InjectRepository(SiteMember) private readonly members: Repository<SiteMember>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly activity: ActivityService,
  ) {}

  // ---------- sites ----------

  async list(user: AuthUser) {
    const sites = await this.sites.find({ where: { companyId: user.companyId }, order: { isActive: 'DESC', name: 'ASC' } });
    const counts = await this.statusCounts('site_id', user.companyId);
    const people: { site_id: string; n: number }[] = await this.sites.query(
      `SELECT m.site_id, COUNT(*)::int AS n FROM site_members m JOIN users u ON u.id = m.user_id WHERE u.company_id = $1 AND u.status <> 'deactivated' GROUP BY 1`,
      [user.companyId],
    );
    const mine = new Set((await this.members.findBy({ userId: user.id })).map((m) => m.siteId));
    const buildings: { site_id: string; n: number }[] = await this.sites.query(`SELECT site_id, COUNT(*)::int AS n FROM buildings WHERE company_id = $1 GROUP BY 1`, [user.companyId]);
    return sites.map((s) => ({
      ...s,
      units: counts.get(s.id) ?? noUnits(),
      buildingCount: buildings.find((b) => b.site_id === s.id)?.n ?? 0,
      memberCount: people.find((p) => p.site_id === s.id)?.n ?? 0,
      mine: mine.has(s.id),
    }));
  }

  async site(companyId: string, id: string) {
    const site = await this.sites.findOneBy({ id, companyId });
    if (!site) throw new NotFoundException({ code: 'SITE_NOT_FOUND', message: 'Site not found' });
    return site;
  }

  async detail(user: AuthUser, id: string) {
    const site = await this.site(user.companyId, id);
    const [buildings, types, members, bySite, byBuilding, byType] = await Promise.all([
      this.buildings.find({ where: { siteId: id }, relations: { floors: true }, order: { code: 'ASC' } }),
      this.types.find({ where: { siteId: id }, order: { kind: 'ASC', name: 'ASC' } }),
      this.memberList(id),
      this.statusCounts('site_id', user.companyId, id),
      this.statusCounts('building_id', user.companyId, id),
      this.statusCounts('unit_type_id', user.companyId, id),
    ]);
    return {
      ...site,
      units: bySite.get(id) ?? noUnits(),
      buildings: buildings.map((b) => ({
        ...b,
        height: heightLabel(b.floorsAbove, b.basements),
        floors: b.floors.sort((x, y) => y.number - x.number),
        units: byBuilding.get(b.id) ?? noUnits(),
      })),
      unitTypes: types.map((t) => ({ ...t, units: byType.get(t.id) ?? noUnits() })),
      members,
    };
  }

  async create(user: AuthUser, dto: CreateSiteDto) {
    const { floorsAbove, basements, ...fields } = dto;
    if (dto.kind === SiteKind.Building && floorsAbove === undefined) {
      throw new BadRequestException({ code: 'FLOORS_REQUIRED', message: 'Say how many floors the building has' });
    }
    const site = await this.guardCode(`Site code ${dto.code} is already used`, 'SITE_CODE_TAKEN', () =>
      this.sites.manager.transaction(async (m) => {
        const site = await m.getRepository(Site).save(m.getRepository(Site).create({ ...withoutNulls(fields, ['status', 'sharedAreas']), companyId: user.companyId }));
        // A single apartment building is one site with one building.
        if (site.kind === SiteKind.Building) {
          await this.insertBuilding(m, site, {
            name: site.name,
            code: 'MAIN',
            floorsAbove: floorsAbove!,
            basements: basements ?? 0,
            status: site.status,
            expectedCompletionOn: site.expectedCompletionOn,
          });
        }
        await this.activity.log(user, { action: 'site.created', entityType: 'site', entityId: site.id, summary: `Added site ${site.name}` }, m);
        return site;
      }),
    );
    return this.detail(user, site.id);
  }

  async update(user: AuthUser, id: string, dto: UpdateSiteDto) {
    const site = await this.site(user.companyId, id);
    const next = withoutNulls(dto, ['name', 'code', 'status', 'sharedAreas', 'isActive']);
    const changes = diff(site, next as Partial<Site>);
    await this.guardCode(`Site code ${dto.code} is already used`, 'SITE_CODE_TAKEN', () => this.sites.save(this.sites.merge(site, next as Partial<Site>)));
    await this.activity.log(user, { action: 'site.updated', entityType: 'site', entityId: id, summary: `Updated site ${site.name}`, changes });
    return this.detail(user, id);
  }

  // ---------- buildings and floors ----------

  async addBuilding(user: AuthUser, siteId: string, dto: CreateBuildingDto) {
    const site = await this.site(user.companyId, siteId);
    if (site.kind === SiteKind.Building) {
      throw new ConflictException({ code: 'SINGLE_BUILDING', message: 'This site is a single building. Make a compound to add more blocks.' });
    }
    await this.guardCode(`Block ${dto.code} already exists here`, 'BUILDING_CODE_TAKEN', () =>
      this.sites.manager.transaction(async (m) => {
        const building = await this.insertBuilding(m, site, dto);
        await this.activity.log(user, { action: 'building.created', entityType: 'building', entityId: building.id, summary: `Added ${building.name} (${heightLabel(building.floorsAbove, building.basements)}) to ${site.name}` }, m);
      }),
    );
    return this.detail(user, siteId);
  }

  async updateBuilding(user: AuthUser, id: string, dto: UpdateBuildingDto) {
    const building = await this.building(user.companyId, id);
    const next = withoutNulls(dto, ['name', 'code', 'floorsAbove', 'basements', 'status', 'completionPercent']);
    // Codes of existing homes carry the block's code, so it's fixed once homes exist.
    if (next.code && next.code !== building.code && (await this.units.existsBy({ buildingId: id }))) {
      throw new ConflictException({ code: 'BUILDING_HAS_UNITS', message: `Homes in this block are already named ${building.code}-…, so its code can't change` });
    }
    const changes = diff(building, next as Partial<Building>);
    await this.guardCode(`Block ${dto.code} already exists here`, 'BUILDING_CODE_TAKEN', () =>
      this.sites.manager.transaction(async (m) => {
        const saved = await m.getRepository(Building).save(m.getRepository(Building).merge(building, next as Partial<Building>));
        await this.syncFloors(m, saved);
        await this.activity.log(user, { action: 'building.updated', entityType: 'building', entityId: id, summary: `Updated ${saved.name}`, changes }, m);
      }),
    );
    return this.detail(user, building.siteId);
  }

  async removeBuilding(user: AuthUser, id: string) {
    const building = await this.building(user.companyId, id);
    const site = await this.site(user.companyId, building.siteId);
    if (site.kind === SiteKind.Building) throw new ConflictException({ code: 'SINGLE_BUILDING', message: "A single-building site can't lose its building" });
    if (await this.units.existsBy({ buildingId: id })) throw new ConflictException({ code: 'BUILDING_HAS_UNITS', message: 'Delete the homes in this block first' });
    await this.buildings.delete({ id });
    await this.activity.log(user, { action: 'building.deleted', entityType: 'building', entityId: id, summary: `Removed ${building.name} from ${site.name}` });
    return this.detail(user, site.id);
  }

  async updateFloor(user: AuthUser, id: string, dto: UpdateFloorDto) {
    const floor = await this.floors.findOne({ where: { id, companyId: user.companyId }, relations: { building: true } });
    if (!floor) throw new NotFoundException({ code: 'FLOOR_NOT_FOUND', message: 'Floor not found' });
    await this.floors.update({ id }, withoutNulls({ label: dto.label, use: dto.use }, ['label', 'use']));
    return this.detail(user, floor.building.siteId);
  }

  async building(companyId: string, id: string) {
    const building = await this.buildings.findOneBy({ id, companyId });
    if (!building) throw new NotFoundException({ code: 'BUILDING_NOT_FOUND', message: 'Building not found' });
    return building;
  }

  private async insertBuilding(m: EntityManager, site: Site, dto: CreateBuildingDto) {
    const repo = m.getRepository(Building);
    const fields = withoutNulls(dto, ['basements', 'status', 'completionPercent']);
    const building = await repo.save(repo.create({ ...fields, siteId: site.id, companyId: site.companyId }));
    await this.syncFloors(m, building);
    return building;
  }

  // Makes the floors match the building's height. New basements start as parking.
  private async syncFloors(m: EntityManager, b: Building) {
    const repo = m.getRepository(Floor);
    const existing = await repo.findBy({ buildingId: b.id });
    const outside = existing.filter((f) => f.number > b.floorsAbove || f.number < -b.basements);
    if (outside.length) {
      if (await m.getRepository(Unit).existsBy({ floorId: In(outside.map((f) => f.id)) })) {
        throw new ConflictException({ code: 'FLOOR_HAS_UNITS', message: 'Some of the floors you are removing have homes on them' });
      }
      await repo.remove(outside);
    }
    const have = new Set(existing.map((f) => f.number));
    const missing: Partial<Floor>[] = [];
    for (let n = -b.basements; n <= b.floorsAbove; n++) {
      if (!have.has(n)) missing.push({ companyId: b.companyId, buildingId: b.id, number: n, label: floorLabel(n), use: n < 0 ? FloorUse.Parking : FloorUse.Homes });
    }
    if (missing.length) await repo.insert(missing);
  }

  // ---------- home types ----------

  async addType(user: AuthUser, siteId: string, dto: CreateUnitTypeDto) {
    const site = await this.site(user.companyId, siteId);
    const type = await this.guardCode(`${site.name} already has a type called ${dto.name}`, 'TYPE_NAME_TAKEN', () =>
      this.types.save(this.types.create({ ...dto, siteId, companyId: user.companyId })),
    );
    await this.activity.log(user, { action: 'unit_type.created', entityType: 'unit_type', entityId: type.id, summary: `Added home type ${type.name} to ${site.name}` });
    return this.detail(user, siteId);
  }

  // Changes the type only. Homes keep the size and price they were created with.
  async updateType(user: AuthUser, id: string, dto: UpdateUnitTypeDto) {
    const type = await this.type(user.companyId, id);
    const next = withoutNulls(dto, ['name', 'kind']);
    const changes = diff(type, next as Partial<UnitType>);
    await this.guardCode(`This site already has a type called ${dto.name}`, 'TYPE_NAME_TAKEN', () => this.types.save(this.types.merge(type, next as Partial<UnitType>)));
    await this.activity.log(user, { action: 'unit_type.updated', entityType: 'unit_type', entityId: id, summary: `Updated home type ${type.name}`, changes });
    return this.detail(user, type.siteId);
  }

  async removeType(user: AuthUser, id: string) {
    const type = await this.type(user.companyId, id);
    const used = await this.units.countBy({ unitTypeId: id });
    if (used) throw new ConflictException({ code: 'TYPE_IN_USE', message: `${used} home(s) use this type`, details: { units: used } });
    await this.types.delete({ id });
    await this.activity.log(user, { action: 'unit_type.deleted', entityType: 'unit_type', entityId: id, summary: `Removed home type ${type.name}` });
    return this.detail(user, type.siteId);
  }

  async type(companyId: string, id: string) {
    const type = await this.types.findOneBy({ id, companyId });
    if (!type) throw new NotFoundException({ code: 'TYPE_NOT_FOUND', message: 'Home type not found' });
    return type;
  }

  // ---------- salespeople ----------

  // Uses the caller's users.update scope: a sales manager can place their own team, and no one else.
  async addMembers(user: AuthUser, siteId: string, dto: AddSiteMembersDto) {
    const site = await this.site(user.companyId, siteId);
    const people: User[] = [];
    if (dto.userIds?.length) {
      const found = await this.users.findBy({ id: In(dto.userIds), companyId: user.companyId, status: Not(UserStatus.Deactivated) });
      if (found.length !== new Set(dto.userIds).size) throw new BadRequestException({ code: 'USER_NOT_ACTIVE', message: 'Pick people who work at this company' });
      for (const p of found) assertInScope(user, 'users.update', p as unknown as Record<string, unknown>, USER_FIELDS);
      people.push(...found);
    }
    if (dto.teamId) {
      const qb = this.users.createQueryBuilder('u').where('u.teamId = :teamId', { teamId: dto.teamId }).andWhere("u.status <> 'deactivated'");
      const team = await applyScope(qb, 'u', user, 'users.update', USER_FIELDS).getMany();
      if (!team.length) throw new BadRequestException({ code: 'TEAM_EMPTY', message: 'That team has no one you can place' });
      people.push(...team);
    }
    if (!people.length) throw new BadRequestException({ code: 'NO_ONE_PICKED', message: 'Pick a person or a team' });
    await this.members.createQueryBuilder().insert().values([...new Set(people.map((p) => p.id))].map((userId) => ({ siteId, userId }))).orIgnore().execute();
    await this.activity.log(user, { action: 'site.members_added', entityType: 'site', entityId: siteId, summary: `Placed ${[...new Set(people.map((p) => p.fullName))].join(', ')} at ${site.name}` });
    return this.memberList(siteId);
  }

  async removeMember(user: AuthUser, siteId: string, userId: string) {
    const site = await this.site(user.companyId, siteId);
    const person = await this.users.findOneBy({ id: userId, companyId: user.companyId });
    if (!person || !(await this.members.existsBy({ siteId, userId }))) throw new NotFoundException({ code: 'NOT_A_MEMBER', message: "They don't sell at this site" });
    assertInScope(user, 'users.update', person as unknown as Record<string, unknown>, USER_FIELDS);
    await this.members.delete({ siteId, userId });
    await this.activity.log(user, { action: 'site.member_removed', entityType: 'site', entityId: siteId, summary: `Took ${person.fullName} off ${site.name}` });
    return this.memberList(siteId);
  }

  private async memberList(siteId: string) {
    const rows = await this.members.find({ where: { siteId }, relations: { user: { team: true, branch: true, role: true } } });
    return rows
      .filter((r) => r.user.status !== UserStatus.Deactivated)
      .map(({ user: u }) => ({ id: u.id, fullName: u.fullName, phone: u.phone, role: u.role.name, teamId: u.teamId, team: u.team?.name ?? null, branch: u.branch?.name ?? null }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }

  // ---------- places ----------

  // Works out where a lead or visit points. A home fills in its building and site, a
  // building fills in its site, and changing the site clears what was picked in the old one.
  async resolvePlace(companyId: string, change: PlaceChange, current: Place = NOWHERE): Promise<Place> {
    const wrong = () => new BadRequestException({ code: 'PLACE_MISMATCH', message: 'That building or home is at another site' });
    if (change.unitId) {
      const unit = await this.units.findOneBy({ id: change.unitId, companyId });
      if (!unit) throw new NotFoundException({ code: 'UNIT_NOT_FOUND', message: 'Home not found' });
      if ((change.siteId && change.siteId !== unit.siteId) || (change.buildingId && change.buildingId !== unit.buildingId)) throw wrong();
      return { siteId: unit.siteId, buildingId: unit.buildingId, unitId: unit.id };
    }
    if (change.buildingId) {
      const building = await this.building(companyId, change.buildingId);
      if (change.siteId && change.siteId !== building.siteId) throw wrong();
      const keepsUnit = change.unitId === undefined && current.buildingId === building.id;
      return { siteId: building.siteId, buildingId: building.id, unitId: keepsUnit ? current.unitId : null };
    }
    if (change.siteId === null) return NOWHERE;
    if (change.siteId && change.siteId !== current.siteId) {
      await this.site(companyId, change.siteId);
      return { siteId: change.siteId, buildingId: null, unitId: null };
    }
    const place = { ...current };
    if (change.unitId === null) place.unitId = null;
    if (change.buildingId === null) Object.assign(place, { buildingId: null, unitId: null });
    return place;
  }

  // The site a person sells at, when it's the only one.
  async onlySiteOf(userId: string): Promise<string | null> {
    const rows = await this.members.find({ where: { userId, site: { isActive: true } }, take: 2 });
    return rows.length === 1 ? rows[0].siteId : null;
  }

  // ---------- helpers ----------

  private async statusCounts(column: 'site_id' | 'building_id' | 'unit_type_id', companyId: string, siteId?: string) {
    const rows: { key: string | null; status: UnitStatus; n: number }[] = await this.units.query(
      `SELECT ${column} AS key, status, COUNT(*)::int AS n FROM units WHERE company_id = $1 AND ($2::uuid IS NULL OR site_id = $2) GROUP BY 1, 2`,
      [companyId, siteId ?? null],
    );
    const out = new Map<string, StatusCounts>();
    for (const r of rows) {
      if (!r.key) continue;
      if (!out.has(r.key)) out.set(r.key, noUnits());
      out.get(r.key)![r.status] = r.n;
    }
    return out;
  }

  private async guardCode<T>(message: string, code: string, work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException({ code, message });
      throw e;
    }
  }
}
