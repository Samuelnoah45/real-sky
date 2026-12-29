import { BadRequestException, ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { isUniqueViolation, withoutNulls } from '../../common/db';
import { AuthUser } from '../access/auth-user';
import { ActivityService, diff } from '../activity/activity.service';
import { SitesService } from '../sites/sites.service';
import { CreatePlanDto, PreviewDto, UpdatePlanDto } from './dto/sales.dto';
import { PaymentPlan } from './payment-plan.entity';
import { buildSchedule, cleanStage, PlanStage, stagesProblem } from './schedule';

// Checks the stages of a plan and keeps only what each one uses.
export function checkedStages(stages: PlanStage[]): PlanStage[] {
  const problem = stagesProblem(stages);
  if (problem) throw new UnprocessableEntityException(problem);
  return stages.map(cleanStage);
}

// The payment plans each company builds for itself.
@Injectable()
export class PaymentPlansService {
  constructor(
    @InjectRepository(PaymentPlan) private readonly repo: Repository<PaymentPlan>,
    private readonly sites: SitesService,
    private readonly activity: ActivityService,
  ) {}

  async list(user: AuthUser) {
    const plans = await this.repo.find({ where: { companyId: user.companyId }, relations: { site: true }, order: { isActive: 'DESC', name: 'ASC' } });
    const used: { id: string; n: number }[] = await this.repo.query('SELECT payment_plan_id AS id, COUNT(*)::int AS n FROM sales WHERE company_id = $1 GROUP BY 1', [user.companyId]);
    return plans.map(({ site, ...p }) => ({ ...p, siteName: site?.name ?? null, saleCount: used.find((u) => u.id === p.id)?.n ?? 0 }));
  }

  async create(user: AuthUser, dto: CreatePlanDto) {
    if (dto.siteId) await this.sites.site(user.companyId, dto.siteId);
    const plan = await this.guardName(dto.name, () =>
      this.repo.save(this.repo.create({ ...withoutNulls(dto, ['isActive']), name: dto.name.trim(), stages: checkedStages(dto.stages), companyId: user.companyId })),
    );
    await this.activity.log(user, { action: 'payment_plan.created', entityType: 'payment_plan', entityId: plan.id, summary: `Added payment plan ${plan.name}` });
    return plan;
  }

  // Sales that already use the plan keep the schedule they were signed with.
  async update(user: AuthUser, id: string, dto: UpdatePlanDto) {
    const plan = await this.find(user.companyId, id);
    if (dto.siteId) await this.sites.site(user.companyId, dto.siteId);
    const next = withoutNulls(dto, ['name', 'stages', 'isActive']) as Partial<PaymentPlan>;
    if (next.name) next.name = next.name.trim();
    if (next.stages) next.stages = checkedStages(next.stages);
    const changes = diff(plan, next);
    await this.guardName(dto.name ?? plan.name, () => this.repo.update({ id }, next as object));
    await this.activity.log(user, { action: 'payment_plan.updated', entityType: 'payment_plan', entityId: id, summary: `Updated payment plan ${plan.name}`, changes });
    return this.find(user.companyId, id);
  }

  async remove(user: AuthUser, id: string) {
    const plan = await this.find(user.companyId, id);
    await this.repo.delete({ id });
    await this.activity.log(user, { action: 'payment_plan.deleted', entityType: 'payment_plan', entityId: id, summary: `Deleted payment plan ${plan.name}` });
  }

  // What a buyer would pay and when, before anything is saved.
  preview(dto: PreviewDto) {
    return buildSchedule(checkedStages(dto.stages), dto.price, dto.signedOn);
  }

  // A plan that can be used for a new sale at a site.
  async offered(companyId: string, id: string, siteId: string) {
    const plan = await this.find(companyId, id);
    if (!plan.isActive) throw new BadRequestException({ code: 'PLAN_INACTIVE', message: `${plan.name} is switched off. Pick another payment plan.` });
    if (plan.siteId && plan.siteId !== siteId) throw new BadRequestException({ code: 'PLAN_OTHER_SITE', message: `${plan.name} is only for another site` });
    return plan;
  }

  private async find(companyId: string, id: string) {
    const plan = await this.repo.findOneBy({ id, companyId });
    if (!plan) throw new NotFoundException({ code: 'PLAN_NOT_FOUND', message: 'Payment plan not found' });
    return plan;
  }

  private async guardName<T>(name: string, work: () => Promise<T>) {
    try {
      return await work();
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException({ code: 'PLAN_NAME_TAKEN', message: `There is already a payment plan called ${name.trim()}` });
      throw e;
    }
  }
}
