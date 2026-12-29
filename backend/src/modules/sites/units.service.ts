import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { isUniqueViolation, withoutNulls } from '../../common/db';
import { sortDirection, sortField, toPage } from '../../common/pagination';
import { ActivityService, diff } from '../activity/activity.service';
import { AuthUser } from '../access/auth-user';
import { CreateUnitDto, GenerateApartmentsDto, GenerateHousesDto, UnitQueryDto, UpdateUnitDto } from './dto/site.dto';
import { Floor } from './floor.entity';
import { Site } from './site.entity';
import { SitesService } from './sites.service';
import { apartmentCode, houseCode } from './unit-codes';
import { isHouse, UnitKind, UnitType } from './unit-type.entity';
import { Unit, UnitStatus } from './unit.entity';

// What a new home copies from its type.
const fromType = (t: UnitType) => ({ unitTypeId: t.id, kind: t.kind, bedrooms: t.bedrooms, bathrooms: t.bathrooms, sizeM2: t.sizeM2, plotAreaM2: t.plotAreaM2, price: t.price });

// The homes and shops of a site.
@Injectable()
export class UnitsService {
  constructor(
    @InjectRepository(Unit) private readonly units: Repository<Unit>,
    @InjectRepository(Floor) private readonly floors: Repository<Floor>,
    @InjectRepository(UnitType) private readonly types: Repository<UnitType>,
    private readonly sites: SitesService,
    private readonly activity: ActivityService,
  ) {}

  async list(user: AuthUser, query: UnitQueryDto) {
    const qb = this.units
      .createQueryBuilder('u')
      .leftJoinAndSelect('u.site', 'site')
      .leftJoinAndSelect('u.building', 'building')
      .leftJoinAndSelect('u.floor', 'floor')
      .leftJoinAndSelect('u.unitType', 'type')
      .where('u.companyId = :companyId', { companyId: user.companyId });
    for (const key of ['siteId', 'buildingId', 'unitTypeId', 'status', 'kind', 'bedrooms'] as const) {
      if (query[key] !== undefined) qb.andWhere(`u.${key} = :${key}`, { [key]: query[key] });
    }
    if (query.minPrice !== undefined) qb.andWhere('u.price >= :minPrice', { minPrice: query.minPrice });
    if (query.maxPrice !== undefined) qb.andWhere('u.price <= :maxPrice', { maxPrice: query.maxPrice });
    if (query.q) qb.andWhere('u.code ILIKE :q', { q: `%${query.q.trim()}%` });
    qb.orderBy(`u.${sortField(query.sort) ?? 'code'}`, sortDirection(query.sort), 'NULLS LAST').addOrderBy('u.id');
    const [rows, total] = await qb.skip((query.page - 1) * query.pageSize).take(query.pageSize).getManyAndCount();
    return toPage(rows.map(unitView), total, query);
  }

  // Every home of one site in a small form, for the site page and for pickers.
  async inventory(user: AuthUser, siteId: string) {
    await this.sites.site(user.companyId, siteId);
    return this.units.find({
      select: { id: true, code: true, buildingId: true, floorId: true, unitTypeId: true, kind: true, bedrooms: true, sizeM2: true, price: true, status: true },
      where: { siteId },
      order: { code: 'ASC' },
    });
  }

  async findOne(user: AuthUser, id: string) {
    const unit = await this.units.findOne({ where: { id, companyId: user.companyId }, relations: { site: true, building: true, floor: true, unitType: true } });
    if (!unit) throw new NotFoundException({ code: 'UNIT_NOT_FOUND', message: 'Home not found' });
    return unit;
  }

  async view(user: AuthUser, id: string) {
    return unitView(await this.findOne(user, id));
  }

  async create(user: AuthUser, siteId: string, dto: CreateUnitDto) {
    const site = await this.sites.site(user.companyId, siteId);
    const type = dto.unitTypeId ? await this.typeOf(site, dto.unitTypeId) : null;
    const floor = dto.floorId ? await this.floorOf(site, dto.floorId) : null;
    const fields = { ...(type ? fromType(type) : {}), ...defined(dto) };
    this.assertPlaced((fields.kind as UnitKind) ?? UnitKind.Apartment, !!floor);
    const [unit] = await this.insert([{ ...fields, code: dto.code.trim(), siteId, buildingId: floor?.buildingId ?? null, floorId: floor?.id ?? null, companyId: user.companyId }]);
    await this.activity.log(user, { action: 'unit.created', entityType: 'unit', entityId: unit.id, summary: `Added ${unit.code} at ${site.name}` });
    return this.view(user, unit.id);
  }

  async generateApartments(user: AuthUser, buildingId: string, dto: GenerateApartmentsDto) {
    const building = await this.sites.building(user.companyId, buildingId);
    const site = await this.sites.site(user.companyId, building.siteId);
    const floors = (await this.floors.findBy({ buildingId })).filter((f) => f.number >= dto.fromFloor && f.number <= dto.toFloor).sort((a, b) => a.number - b.number);
    if (!floors.length) throw new BadRequestException({ code: 'NO_FLOORS', message: `${building.name} has no floors in that range` });
    const types = await this.types.findBy({ id: In(dto.unitTypeIds), siteId: site.id });
    const layout = dto.unitTypeIds.map((id) => types.find((t) => t.id === id));
    if (layout.some((t) => !t)) throw new NotFoundException({ code: 'TYPE_NOT_FOUND', message: 'Pick home types from this site' });
    for (const t of layout) this.assertPlaced(t!.kind, true);

    const rows = floors.flatMap((floor) =>
      layout.map((t, i) => ({
        ...fromType(t!),
        code: apartmentCode(site.kind, building.code, floor.number, i + 1),
        siteId: site.id,
        buildingId,
        floorId: floor.id,
        companyId: user.companyId,
      })),
    );
    await this.insert(rows);
    await this.activity.log(user, { action: 'unit.generated', entityType: 'building', entityId: buildingId, summary: `Added ${rows.length} homes to ${building.name} at ${site.name}` });
    return { created: rows.length, first: rows[0].code, last: rows[rows.length - 1].code };
  }

  async generateHouses(user: AuthUser, siteId: string, dto: GenerateHousesDto) {
    const site = await this.sites.site(user.companyId, siteId);
    const type = await this.typeOf(site, dto.unitTypeId);
    this.assertPlaced(type.kind, false);
    const rows = Array.from({ length: dto.count }, (_, i) => ({ ...fromType(type), code: houseCode(dto.prefix, dto.from + i), siteId, companyId: user.companyId }));
    await this.insert(rows);
    await this.activity.log(user, { action: 'unit.generated', entityType: 'site', entityId: siteId, summary: `Added ${rows.length} homes (${type.name}) at ${site.name}` });
    return { created: rows.length, first: rows[0].code, last: rows[rows.length - 1].code };
  }

  async update(user: AuthUser, id: string, dto: UpdateUnitDto) {
    const unit = await this.findOne(user, id);
    const { unitTypeId, ...rest } = dto;
    const next: Partial<Unit> = withoutNulls(rest, ['code', 'kind', 'status']);
    if (unitTypeId) {
      const type = await this.typeOf(unit.site, unitTypeId);
      Object.assign(next, { unitTypeId, kind: next.kind ?? type.kind });
    } else if (unitTypeId === null) next.unitTypeId = null;
    if (next.kind) this.assertPlaced(next.kind, !!unit.floorId);
    // The buyer's lead decides the status of a reserved or sold home.
    if (next.status && next.status !== unit.status) await this.assertNotHeld(id, 'Move or close that lead to change the status');
    const changes = diff(unit, next);
    try {
      await this.units.update({ id }, next);
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException({ code: 'UNIT_CODE_TAKEN', message: `${next.code} is already used at this site` });
      throw e;
    }
    await this.activity.log(user, { action: 'unit.updated', entityType: 'unit', entityId: id, summary: `Updated ${unit.code} at ${unit.site.name}`, changes });
    return this.view(user, id);
  }

  async remove(user: AuthUser, id: string) {
    const unit = await this.findOne(user, id);
    if (unit.status === UnitStatus.Reserved || unit.status === UnitStatus.Sold) throw new ConflictException({ code: 'UNIT_TAKEN', message: `${unit.code} is ${unit.status}, so it can't be deleted` });
    const [past] = await this.units.query('SELECT 1 FROM reservations WHERE unit_id = $1 UNION SELECT 1 FROM sales WHERE unit_id = $1 LIMIT 1', [id]);
    if (past) throw new ConflictException({ code: 'UNIT_HAS_HISTORY', message: `${unit.code} was reserved or sold before, so it stays on record. Mark it as not for sale instead.` });
    await this.units.delete({ id });
    await this.activity.log(user, { action: 'unit.deleted', entityType: 'unit', entityId: id, summary: `Deleted ${unit.code} at ${unit.site.name}` });
  }

  private async assertNotHeld(unitId: string, hint: string) {
    const [lead] = await this.units.query(
      `SELECT l.id FROM leads l WHERE l.unit_id = $1 AND l.stage IN ('reserved', 'contract_signed', 'paying', 'handed_over') LIMIT 1`,
      [unitId],
    );
    if (lead) throw new ConflictException({ code: 'UNIT_HELD_BY_LEAD', message: `A customer's lead holds this home. ${hint}.` });
  }

  private assertPlaced(kind: UnitKind, onFloor: boolean) {
    if (isHouse(kind) && onFloor) throw new BadRequestException({ code: 'HOUSE_ON_FLOOR', message: "Villas and row houses stand on their own, so they don't go on a floor" });
    if (!isHouse(kind) && !onFloor) throw new BadRequestException({ code: 'FLOOR_REQUIRED', message: 'Pick the floor this home is on' });
  }

  private async typeOf(site: Site, id: string) {
    const type = await this.types.findOneBy({ id, siteId: site.id });
    if (!type) throw new NotFoundException({ code: 'TYPE_NOT_FOUND', message: 'Pick a home type from this site' });
    return type;
  }

  private async floorOf(site: Site, id: string) {
    const floor = await this.floors.findOne({ where: { id, building: { siteId: site.id } }, relations: { building: true } });
    if (!floor) throw new NotFoundException({ code: 'FLOOR_NOT_FOUND', message: 'Pick a floor at this site' });
    return floor;
  }

  // All or nothing: a code that's taken stops the whole batch.
  private async insert(rows: Partial<Unit>[]) {
    const taken = await this.units.find({ select: { id: true, code: true }, where: { siteId: rows[0].siteId, code: In(rows.map((r) => r.code!)) }, take: 5 });
    if (taken.length) throw new ConflictException({ code: 'UNIT_CODE_TAKEN', message: `Already used at this site: ${taken.map((t) => t.code).join(', ')}`, details: { codes: taken.map((t) => t.code) } });
    try {
      return await this.units.save(rows.map((r) => this.units.create(r)), { chunk: 200 });
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException({ code: 'UNIT_CODE_TAKEN', message: 'One of these codes was just added by someone else' });
      throw e;
    }
  }
}

const defined = <T extends object>(dto: T) => Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined && v !== null)) as Partial<T>;

export const unitView = (u: Unit) => ({
  ...u,
  site: u.site && { id: u.site.id, name: u.site.name, code: u.site.code, kind: u.site.kind },
  building: u.building && { id: u.building.id, name: u.building.name, code: u.building.code },
  floor: u.floor && { id: u.floor.id, number: u.floor.number, label: u.floor.label },
  unitType: u.unitType && { id: u.unitType.id, name: u.unitType.name },
});
