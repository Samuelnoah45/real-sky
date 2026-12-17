// End-to-end check of user management against a real PostgreSQL database.
// Needs an empty test database; see docs/user-management.md, "Running the tests".
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request = require('supertest');
import { DataSource } from 'typeorm';

process.env.POSTGRES_DB = process.env.POSTGRES_TEST_DB ?? 'realsky_test';
process.env.DB_SYNCHRONIZE = 'false';
process.env.DB_MIGRATE_ON_START = 'false';
process.env.JWT_SECRET ??= 'e2e-only-secret-that-is-long-enough-123456';
process.env.APP_URL ??= 'http://localhost:5173';

const PASSWORD = 'Sky-test-2026';

describe('User management (e2e)', () => {
  let app: NestExpressApplication;
  const tokens: Record<string, string> = {};
  const ids: Record<string, string> = {};

  const as = (who: string) => ({ Authorization: `Bearer ${tokens[who]}` });
  const tokenFrom = (url: string) => new URL(url).searchParams.get('token')!;
  const refreshCookie = (res: request.Response) =>
    ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('rs_refresh='))!.split(';')[0];

  beforeAll(async () => {
    // Imported after the env is set, because the data source reads it on load.
    const { AppModule } = await import('../src/app.module');
    const { configureApp } = await import('../src/main');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();

    const db = app.get(DataSource);
    await db.dropDatabase();
    await db.runMigrations();
  });

  afterAll(async () => {
    await app?.close();
  });

  const api = () => request(app.getHttpServer());

  async function invite(as_: string, body: Record<string, unknown>) {
    const res = await api().post('/api/users/invite').set(as(as_)).send(body);
    if (res.status !== 201) throw new Error(`invite ${res.status} ${JSON.stringify(res.body)}`);
    return res.body as { user: { id: string }; inviteUrl: string };
  }

  async function accept(name: string, inviteUrl: string) {
    const res = await api().post('/api/auth/invitation/accept').send({ token: tokenFrom(inviteUrl), password: PASSWORD });
    if (res.status !== 201) throw new Error(`accept ${res.status} ${JSON.stringify(res.body)}`);
    tokens[name] = res.body.accessToken;
    ids[name] = res.body.user.id;
  }

  it('registers a company with its owner and built-in roles', async () => {
    const res = await api()
      .post('/api/auth/register')
      .send({ companyName: 'Bole Homes', fullName: 'Owner One', email: 'owner@bole.test', password: PASSWORD });
    expect(res.status).toBe(201);
    expect(refreshCookie(res)).toBeDefined();
    tokens.owner = res.body.accessToken;

    const me = await api().get('/api/me').set(as('owner'));
    expect(me.status).toBe(200);
    expect(me.body.role.key).toBe('owner');

    const roles = await api().get('/api/roles').set(as('owner'));
    const keys = roles.body.map((r: { key: string }) => r.key);
    expect(keys).toEqual(expect.arrayContaining(['owner', 'company_admin', 'branch_manager', 'sales_manager', 'sales_agent', 'finance_officer', 'front_desk']));
    for (const r of roles.body) ids[`role:${r.key}`] = r.id;
  });

  it('blocks requests without a token', async () => {
    const res = await api().get('/api/users');
    expect(res.status).toBe(401);
  });

  it('sets up a branch, two teams and invites staff into them', async () => {
    const branch = await api().post('/api/branches').set(as('owner')).send({ name: 'Bole branch', code: 'BOLE' });
    expect(branch.status).toBe(201);
    ids.branch = branch.body.id;
    for (const name of ['Team A', 'Team B']) {
      const team = await api().post('/api/teams').set(as('owner')).send({ name, branchId: ids.branch });
      expect(team.status).toBe(201);
      ids[name] = team.body.id;
    }

    const manager = await invite('owner', { fullName: 'Manager A', email: 'manager@bole.test', roleId: ids['role:sales_manager'], teamId: ids['Team A'] });
    const agent1 = await invite('owner', { fullName: 'Agent A1', email: 'a1@bole.test', roleId: ids['role:sales_agent'], teamId: ids['Team A'] });
    const agent2 = await invite('owner', { fullName: 'Agent B1', email: 'b1@bole.test', roleId: ids['role:sales_agent'], teamId: ids['Team B'] });

    const preview = await api().get('/api/auth/invitation').query({ token: tokenFrom(agent1.inviteUrl) });
    expect(preview.status).toBe(200);

    await api().patch(`/api/teams/${ids['Team A']}`).set(as('owner')).send({ leaderUserId: manager.user.id }).expect(200);
    await accept('manager', manager.inviteUrl);
    await accept('agent1', agent1.inviteUrl);
    await accept('agent2', agent2.inviteUrl);

    // An invitation link works once.
    const again = await api().post('/api/auth/invitation/accept').send({ token: tokenFrom(agent1.inviteUrl), password: PASSWORD });
    expect(again.status).toBeGreaterThanOrEqual(400);

    const summary = await api().get('/api/users/summary').set(as('owner'));
    expect(summary.body.active).toBe(4);
  });

  it('shows each person only the records in their scope', async () => {
    const c1 = await api().post('/api/customers').set(as('agent1')).send({ fullName: 'Customer of A1' });
    const c2 = await api().post('/api/customers').set(as('agent2')).send({ fullName: 'Customer of B1' });
    expect(c1.status).toBe(201);
    expect(c2.status).toBe(201);
    expect(c1.body.ownerUserId).toBe(ids.agent1);
    expect(c1.body.teamId).toBe(ids['Team A']);

    const names = async (who: string) =>
      (await api().get('/api/customers').set(as(who))).body.map((c: { fullName: string }) => c.fullName).sort();
    expect(await names('agent1')).toEqual(['Customer of A1']);
    expect(await names('manager')).toEqual(['Customer of A1']);
    expect(await names('owner')).toEqual(['Customer of A1', 'Customer of B1']);

    const peek = await api().get(`/api/customers/${c2.body.id}`).set(as('agent1'));
    expect([403, 404]).toContain(peek.status);

    // The manager can hand Team A's customer to another Team A member, but not to Team B.
    const toB = await api().post(`/api/customers/${c1.body.id}/assign`).set(as('manager')).send({ userId: ids.agent2 });
    expect(toB.status).toBe(403);
  });

  it('stops people from giving away more access than they have', async () => {
    const noRoles = await api().post('/api/roles').set(as('manager')).send({ name: 'Mine', permissions: { 'customers.read': 'company' } });
    expect(noRoles.status).toBe(403);

    const asOwner = await api()
      .post('/api/users/invite')
      .set(as('manager'))
      .send({ fullName: 'Sneaky', email: 'sneaky@bole.test', roleId: ids['role:owner'], teamId: ids['Team A'] });
    expect(asOwner.status).toBe(403);

    const custom = await api()
      .post('/api/roles')
      .set(as('owner'))
      .send({ name: 'Listing assistant', permissions: { 'properties.read': 'company', 'properties.update': 'own', 'made.up': 'company' } });
    expect(custom.status).toBe(201);
    expect(custom.body.permissions).toEqual({ 'properties.read': 'company', 'properties.update': 'own' });

    const ownerRole = await api().patch(`/api/roles/${ids['role:owner']}`).set(as('owner')).send({ name: 'Boss' });
    expect(ownerRole.status).toBe(403);

    const lastOwner = await api().post('/api/users/' + (await api().get('/api/me').set(as('owner'))).body.id + '/suspend').set(as('owner')).send({ reason: 'test' });
    expect(lastOwner.status).toBeGreaterThanOrEqual(400);
  });

  it('signs a suspended person out straight away', async () => {
    const res = await api().post(`/api/users/${ids.agent1}/suspend`).set(as('owner')).send({ reason: 'On leave' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('suspended');

    expect((await api().get('/api/me').set(as('agent1'))).status).toBe(401);
    const login = await api().post('/api/auth/login').send({ email: 'a1@bole.test', password: PASSWORD });
    expect(login.status).toBe(403);
    expect(login.body.code).toBe('ACCOUNT_SUSPENDED');

    await api().post(`/api/users/${ids.agent1}/reactivate`).set(as('owner')).send({}).expect(200);
  });

  it('rotates refresh tokens and ends the session when an old one is reused', async () => {
    const login = await api().post('/api/auth/login').send({ email: 'b1@bole.test', password: PASSWORD });
    expect(login.status).toBe(200);
    const first = refreshCookie(login);

    const refreshed = await api().post('/api/auth/refresh').set('Cookie', first);
    expect(refreshed.status).toBe(200);
    const second = refreshCookie(refreshed);
    expect(second).not.toEqual(first);

    const reuse = await api().post('/api/auth/refresh').set('Cookie', first);
    expect(reuse.status).toBe(401);
    const afterReuse = await api().post('/api/auth/refresh').set('Cookie', second);
    expect(afterReuse.status).toBe(401);
  });

  it('locks an account after too many wrong passwords and lets an admin unlock it', async () => {
    for (let i = 0; i < 5; i++) await api().post('/api/auth/login').send({ email: 'manager@bole.test', password: 'wrong-pass-123' });
    const locked = await api().post('/api/auth/login').send({ email: 'manager@bole.test', password: PASSWORD });
    expect(locked.body.code).toBe('ACCOUNT_LOCKED');

    const me = await api().get('/api/users').query({ q: 'manager@bole.test' }).set(as('owner'));
    await api().post(`/api/users/${me.body.data[0].id}/unlock`).set(as('owner')).send({}).expect(200);
    expect((await api().post('/api/auth/login').send({ email: 'manager@bole.test', password: PASSWORD })).status).toBe(200);
  });

  it('resets a password from an admin link and signs out old sessions', async () => {
    const link = await api().post(`/api/users/${ids.agent2}/password-reset`).set(as('owner')).send({});
    expect(link.status).toBe(201);
    const reset = await api().post('/api/auth/password/reset').send({ token: tokenFrom(link.body.resetUrl), password: 'New-sky-pass-9' });
    expect(reset.status).toBe(200);
    expect((await api().get('/api/me').set(as('agent2'))).status).toBe(401);
    expect((await api().post('/api/auth/login').send({ email: 'b1@bole.test', password: 'New-sky-pass-9' })).status).toBe(200);
  });

  it('deactivates a person and moves their records to someone else', async () => {
    const res = await api()
      .post(`/api/users/${ids.agent1}/deactivate`)
      .set(as('owner'))
      .send({ reason: 'Left the company', transferToUserId: ids.manager });
    expect(res.status).toBe(200);
    expect(res.body.user.status).toBe('deactivated');
    expect(res.body.transferred.customers).toBe(1);

    const managerSees = await api().get('/api/customers').set(as('manager'));
    expect(managerSees.body[0].ownerUserId).toBe(ids.manager);
  });

  it('keeps an activity log of what people did', async () => {
    const res = await api().get('/api/activity').set(as('owner'));
    expect(res.status).toBe(200);
    const actions = res.body.data.map((a: { action: string }) => a.action);
    expect(actions).toEqual(expect.arrayContaining(['user.invited', 'user.suspended', 'user.deactivated', 'role.created']));
  });
});
