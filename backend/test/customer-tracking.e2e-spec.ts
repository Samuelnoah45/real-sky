// End-to-end check of sites, the lead pipeline, follow-ups and visits against a real
// PostgreSQL database. See docs/customer-tracking.md, "Running the tests".
import { inHours, TestApi } from './support';

describe('Sites and customer tracking (e2e)', () => {
  const t = new TestApi();
  const { ids } = t;
  const call = t.call.bind(t);
  const lead = (who: string, body: object, status = 201) => call(who, 'post', '/leads', status, body);
  const unitStatus = async (id: string) => (await call('owner', 'get', `/units/${id}`, 200)).status;

  beforeAll(async () => {
    await t.start();
    await t.register('owner', 'Bole Homes');
    await t.register('rival', 'Other Homes');
    ids.branch = (await call('owner', 'post', '/branches', 201, { name: 'Bole', code: 'BOLE' })).id;
    for (const name of ['teamA', 'teamB']) ids[name] = (await call('owner', 'post', '/teams', 201, { name, branchId: ids.branch })).id;
    await t.join('owner', 'manager', 'sales_manager', { teamId: ids.teamA });
    await t.join('owner', 'abel', 'sales_agent', { teamId: ids.teamA });
    await t.join('owner', 'sara', 'sales_agent', { teamId: ids.teamA });
    await t.join('owner', 'dawit', 'sales_agent', { teamId: ids.teamB });
    await t.join('owner', 'desk', 'front_desk', { branchId: ids.branch });
  }, 30_000);

  afterAll(() => t.stop());

  // ---------- sites ----------

  it('adds a single apartment building with its floors', async () => {
    const site = await call('owner', 'post', '/sites', 201, { name: 'Sarbet Tower', code: 'sar', kind: 'building', floorsAbove: 4, basements: 1 });
    ids.tower = site.id;
    expect(site.code).toBe('SAR');
    expect(site.buildings).toHaveLength(1);
    expect(site.buildings[0].height).toBe('G+4, 1 basement');
    expect(site.buildings[0].floors.map((f: { number: number }) => f.number)).toEqual([4, 3, 2, 1, 0, -1]);
    ids.towerBlock = site.buildings[0].id;

    await call('owner', 'post', `/sites/${site.id}/buildings`, 409, { name: 'Second', code: 'B', floorsAbove: 2 });
    await call('owner', 'post', '/sites', 409, { name: 'Again', code: 'SAR', kind: 'compound' });
    await call('owner', 'post', '/sites', 400, { name: 'No floors', code: 'NF', kind: 'building' });
    await call('abel', 'post', '/sites', 403, { name: 'Mine', code: 'M', kind: 'compound' });
  });

  it('fills whole floors with homes and names them by floor and door', async () => {
    const withType = await call('owner', 'post', `/sites/${ids.tower}/unit-types`, 201, { name: '2 bedroom', kind: 'apartment', bedrooms: 2, sizeM2: 95.5, price: 9_500_000 });
    ids.twoBed = withType.unitTypes[0].id;
    const made = await call('owner', 'post', `/buildings/${ids.towerBlock}/units`, 201, { fromFloor: 1, toFloor: 4, unitTypeIds: [ids.twoBed, ids.twoBed, ids.twoBed] });
    expect(made).toEqual({ created: 12, first: '0101', last: '0403' });
    // Nothing is added when one of the codes is taken.
    await call('owner', 'post', `/buildings/${ids.towerBlock}/units`, 409, { fromFloor: 0, toFloor: 1, unitTypeIds: [ids.twoBed] });
    const homes = await call('abel', 'get', `/units?siteId=${ids.tower}&bedrooms=2&maxPrice=9500000`, 200);
    expect(homes.meta.total).toBe(12);
    ids.home1 = homes.data[0].id;
    ids.home2 = homes.data[1].id;
    expect(homes.data[0]).toMatchObject({ code: '0101', sizeM2: 95.5, price: 9_500_000, status: 'available', floor: { number: 1 } });
  });

  it('adds a compound with blocks and villas', async () => {
    const site = await call('owner', 'post', '/sites', 201, { name: 'Ayat Village', code: 'AYAT', kind: 'compound', sharedAreas: ['Parking', 'Playground'] });
    ids.compound = site.id;
    const block = await call('owner', 'post', `/sites/${site.id}/buildings`, 201, { name: 'Block B', code: 'b', floorsAbove: 7 });
    ids.blockB = block.buildings[0].id;
    let detail = await call('owner', 'post', `/sites/${site.id}/unit-types`, 201, { name: 'Studio', kind: 'studio', bedrooms: 0, sizeM2: 45 });
    const studio = detail.unitTypes.find((x: { name: string }) => x.name === 'Studio').id;
    detail = await call('owner', 'post', `/sites/${site.id}/unit-types`, 201, { name: 'Villa G+1', kind: 'villa', bedrooms: 4, plotAreaM2: 250, storeys: 2 });
    const villa = detail.unitTypes.find((x: { name: string }) => x.name === 'Villa G+1').id;

    expect((await call('owner', 'post', `/buildings/${ids.blockB}/units`, 201, { fromFloor: 7, toFloor: 7, unitTypeIds: [studio, studio] })).last).toBe('B-0702');
    expect(await call('owner', 'post', `/sites/${site.id}/houses`, 201, { unitTypeId: villa, prefix: 'v', from: 1, count: 3 })).toEqual({ created: 3, first: 'V-01', last: 'V-03' });
    await call('owner', 'post', `/buildings/${ids.blockB}/units`, 400, { fromFloor: 1, toFloor: 1, unitTypeIds: [villa] });
    await call('owner', 'post', `/sites/${site.id}/houses`, 400, { unitTypeId: studio, prefix: 'S', from: 1, count: 1 });
    // A block that has homes keeps its code, and floors with homes can't be cut off.
    await call('owner', 'patch', `/buildings/${ids.blockB}`, 409, { code: 'C' });
    await call('owner', 'patch', `/buildings/${ids.blockB}`, 409, { floorsAbove: 5 });
    expect((await call('owner', 'patch', `/buildings/${ids.blockB}`, 200, { floorsAbove: 9 })).buildings[0].floors).toHaveLength(10);
    expect((await call('owner', 'get', '/sites', 200)).find((s: { id: string }) => s.id === site.id)).toMatchObject({ units: { available: 5 }, buildingCount: 1 });
  });

  it('groups salespeople by site, one person at several sites', async () => {
    expect(await call('owner', 'post', `/sites/${ids.tower}/members`, 201, { teamId: ids.teamA })).toHaveLength(3);
    const members = await call('owner', 'post', `/sites/${ids.compound}/members`, 201, { userIds: [ids.abel, ids.dawit] });
    expect(members.map((m: { fullName: string }) => m.fullName)).toEqual(['abel', 'dawit']);
    expect((await call('owner', 'get', `/users/${ids.abel}`, 200)).sites.map((s: { name: string }) => s.name)).toEqual(['Ayat Village', 'Sarbet Tower']);
    // A sales manager places their own team only.
    await call('manager', 'post', `/sites/${ids.compound}/members`, 201, { userIds: [ids.sara] });
    await call('manager', 'post', `/sites/${ids.tower}/members`, 403, { userIds: [ids.dawit] });
    await call('manager', 'delete', `/sites/${ids.compound}/members/${ids.sara}`, 200);
    await call('abel', 'post', `/sites/${ids.tower}/members`, 403, { userIds: [ids.dawit] });
  });

  // ---------- leads ----------

  it('adds a lead a salesperson brought in, with the customer and the first follow-up', async () => {
    const made = await lead('sara', { customer: { fullName: 'Hana Bekele', phone: '0911 23 45 67' }, budget: 10_000_000, bedrooms: 2, nextFollowUp: { dueAt: inHours(24) } });
    ids.hana = made.id;
    expect(made).toMatchObject({ stage: 'contacted', source: 'field', ownerName: 'sara', broughtInByName: 'sara', customer: { phone: '+251911234567' }, site: { name: 'Sarbet Tower' }, attention: [] });
    expect(made.nextFollowUpAt).toBeTruthy();
    // The same person for the same place, typed another way.
    const again = await lead('sara', { customer: { fullName: 'Hana B', phone: '+251911234567' } }, 409);
    expect(again).toMatchObject({ code: 'LEAD_ALREADY_OPEN', details: { leadId: made.id } });
    // The same person at another site is a second lead for the same customer.
    const second = await lead('sara', { customer: { fullName: 'Hana B', phone: '251911234567' }, siteId: ids.compound });
    expect(second.customerId).toBe(made.customerId);
    ids.hanaSecond = second.id;
    // Someone else's customer isn't shown, only that a colleague has them.
    expect((await lead('dawit', { customer: { fullName: 'Hana', phone: '0911234567' } }, 409)).code).toBe('CUSTOMER_WITH_SOMEONE_ELSE');
  });

  it('gives a walk-in from the front desk to a salesperson, with no one credited', async () => {
    const made = await lead('desk', { customer: { fullName: 'Walk In', phone: '0922000001' }, source: 'walk_in', ownerUserId: ids.dawit });
    ids.walkIn = made.id;
    expect(made).toMatchObject({ stage: 'new', ownerName: 'dawit', broughtInByName: null, attention: ['no_next_step', 'uncontacted'], canOpen: false, canOpenCustomer: false });
    await call('desk', 'get', `/leads/${made.id}`, 404);
    await call('dawit', 'get', `/customers/${made.customerId}/overview`, 200);
    await lead('abel', { customer: { fullName: 'X' }, ownerUserId: ids.dawit }, 403);
    await lead('abel', {}, 400);
  });

  it('shows each person the leads in their reach and nothing from other companies', async () => {
    const mine = async (who: string) => (await call(who, 'get', '/leads', 200)).meta.total;
    expect([await mine('sara'), await mine('abel'), await mine('dawit'), await mine('manager'), await mine('owner'), await mine('rival')]).toEqual([2, 0, 1, 2, 3, 0]);
    await call('abel', 'get', `/leads/${ids.hana}`, 404);
    await call('rival', 'get', `/leads/${ids.hana}`, 404);
    await call('rival', 'get', `/sites/${ids.tower}`, 404);
    await call('rival', 'get', `/units/${ids.home1}`, 404);
    await lead('rival', { customer: { fullName: 'Y' }, unitId: ids.home1 }, 404);
    await call('rival', 'post', '/visits', 404, { leadId: ids.hana, scheduledAt: inHours(2) });
  });

  it('counts an answered call as contact, and a missed one not', async () => {
    let l = await call('dawit', 'post', `/leads/${ids.walkIn}/activities`, 201, { type: 'call', body: 'No answer', outcome: 'no_answer' });
    expect(l).toMatchObject({ stage: 'new', firstContactedAt: null });
    l = await call('dawit', 'post', `/leads/${ids.walkIn}/activities`, 201, { type: 'call', body: 'Wants a villa', outcome: 'reached' });
    expect(l.stage).toBe('contacted');
    expect(l.firstContactedAt).toBeTruthy();
    await call('dawit', 'post', `/leads/${ids.walkIn}/activities`, 400, { type: 'stage_change', body: 'x' });
    await call('dawit', 'post', `/leads/${ids.walkIn}/activities`, 400, { type: 'note', body: 'x', occurredAt: inHours(5) });
    const story = await call('dawit', 'get', `/leads/${ids.walkIn}/activities`, 200);
    expect(story.data.map((a: { type: string }) => a.type).sort()).toEqual(['call', 'call', 'lead_created', 'stage_change']);
  });

  // ---------- follow-ups ----------

  it('plans, finishes and chains follow-ups', async () => {
    const list = await call('sara', 'get', `/follow-ups?leadId=${ids.hana}`, 200);
    expect(list.data[0]).toMatchObject({ title: 'Call Hana Bekele', status: 'open', overdue: false });
    const done = await call('sara', 'post', `/follow-ups/${list.data[0].id}/complete`, 200, { result: 'Will visit', outcome: 'reached', nextFollowUp: { dueAt: inHours(-1), title: 'Send floor plan', type: 'send_info' } });
    expect(done).toMatchObject({ status: 'done', result: 'Will visit', closedByName: 'sara' });
    await call('sara', 'post', `/follow-ups/${list.data[0].id}/complete`, 409, {});

    expect(await call('sara', 'get', '/follow-ups/summary', 200)).toMatchObject({ open: 1, overdue: 1 });
    const overdue = await call('manager', 'get', '/leads?attention=overdue', 200);
    expect(overdue.data.map((l: { id: string }) => l.id)).toEqual([ids.hana]);
    expect((await call('manager', 'get', '/leads/summary', 200)).attention).toMatchObject({ overdue: 1, no_next_step: 1 });

    const next = (await call('sara', 'get', '/follow-ups?view=overdue', 200)).data[0];
    expect((await call('sara', 'patch', `/follow-ups/${next.id}`, 200, { dueAt: inHours(48) })).overdue).toBe(false);
    await call('abel', 'patch', `/follow-ups/${next.id}`, 404, { title: 'x' });
    await call('sara', 'patch', `/follow-ups/${next.id}`, 403, { ownerUserId: ids.dawit });
  });

  // ---------- visits ----------

  it('books visits, refuses clashes and moves the lead forward', async () => {
    const visit = await call('sara', 'post', '/visits', 201, { leadId: ids.hana, scheduledAt: inHours(3), unitId: ids.home1 });
    ids.visit = visit.id;
    expect(visit).toMatchObject({ status: 'scheduled', unit: { code: '0101' }, site: { name: 'Sarbet Tower' }, ownerName: 'sara' });
    expect((await call('sara', 'get', `/leads/${ids.hana}`, 200)).stage).toBe('site_visit');

    expect((await call('sara', 'post', '/visits', 409, { leadId: ids.hanaSecond, scheduledAt: inHours(3.5) })).code).toBe('VISIT_CLASH');
    await call('sara', 'post', '/visits', 201, { leadId: ids.hanaSecond, scheduledAt: inHours(4), kind: 'office' });
    expect((await call('sara', 'get', `/leads/${ids.hanaSecond}`, 200)).stage).toBe('contacted');
    await call('sara', 'post', '/visits', 400, { leadId: ids.hana, scheduledAt: inHours(-3) });
    await call('sara', 'post', '/visits', 400, { leadId: ids.hana, scheduledAt: inHours(9), siteId: ids.compound, unitId: ids.home1 });
    await call('sara', 'patch', `/visits/${ids.visit}`, 409, { scheduledAt: inHours(4.2) });
    expect((await call('sara', 'patch', `/visits/${ids.visit}`, 200, { scheduledAt: inHours(6) })).rescheduledCount).toBe(1);
    await call('sara', 'post', `/visits/${ids.visit}/no-show`, 409, {});
  });

  it('books only one of two visits made at the same moment', async () => {
    const at = inHours(30);
    const book = () => call('dawit', 'post', '/visits', 201, { leadId: ids.walkIn, scheduledAt: at }).then(() => 'booked', (e: Error) => (/VISIT_CLASH/.test(e.message) ? 'clash' : e.message));
    expect((await Promise.all([book(), book(), book()])).sort()).toEqual(['booked', 'clash', 'clash']);
  });

  it('keeps the visit history with what the customer thought', async () => {
    const done = await call('sara', 'post', `/visits/${ids.visit}/complete`, 200, { interest: 5, feedback: 'Loved the view', partySize: 3, nextFollowUp: { dueAt: inHours(20) } });
    expect(done).toMatchObject({ status: 'completed', interest: 5 });
    await call('sara', 'post', `/visits/${ids.visit}/cancel`, 409, {});
    // One that was never booked.
    await call('sara', 'post', '/visits', 201, { leadId: ids.hana, scheduledAt: inHours(-48), happened: true, interest: 3, feedback: 'Saw the show home' });
    const past = await call('sara', 'get', '/visits?view=past', 200);
    expect(past.data.map((v: { interest: number }) => v.interest)).toEqual([5, 3]);
    const { customerId } = await call('sara', 'get', `/leads/${ids.hana}`, 200);
    const overview = await call('sara', 'get', `/customers/${customerId}/overview`, 200);
    expect([overview.leads.length, overview.visits.length]).toEqual([2, 3]);
    ids.hanaCustomer = customerId;
  });

  // ---------- pipeline and homes ----------

  it('holds a home for one buyer from Reserved on', async () => {
    expect((await call('sara', 'patch', `/leads/${ids.hana}/stage`, 422, { stage: 'reserved' })).code).toBe('HOME_REQUIRED');
    expect(await call('sara', 'patch', `/leads/${ids.hana}/stage`, 200, { stage: 'reserved', unitId: ids.home1 })).toMatchObject({ stage: 'reserved', unit: { code: '0101', status: 'reserved' } });
    // The lead with the home still covers the site, so adding the customer again is caught.
    expect((await lead('sara', { customer: { fullName: 'Hana', phone: '0911234567' } }, 409)).code).toBe('LEAD_ALREADY_OPEN');
    expect((await call('dawit', 'patch', `/leads/${ids.walkIn}/stage`, 409, { stage: 'reserved', unitId: ids.home1 })).code).toBe('HOME_NOT_AVAILABLE');
    expect((await call('owner', 'patch', `/units/${ids.home1}`, 409, { status: 'available' })).code).toBe('UNIT_HELD_BY_LEAD');
    await call('owner', 'delete', `/units/${ids.home1}`, 409);
    await call('owner', 'delete', `/leads/${ids.hana}`, 409);

    // Picking another home frees the first one.
    await call('sara', 'patch', `/leads/${ids.hana}`, 200, { unitId: ids.home2 });
    expect([await unitStatus(ids.home1), await unitStatus(ids.home2)]).toEqual(['available', 'reserved']);
    await call('sara', 'patch', `/leads/${ids.hana}`, 422, { unitId: null });

    // Signing needs a sale, and the sale moves the lead.
    expect((await call('sara', 'patch', `/leads/${ids.hana}/stage`, 422, { stage: 'contract_signed' })).code).toBe('SALE_REQUIRED');
    const plan = await call('owner', 'post', '/payment-plans', 201, { name: 'All at once', stages: [{ label: 'Full price', percent: 100, trigger: 'on_signing' }] });
    await call('sara', 'post', '/sales', 201, { leadId: ids.hana, paymentPlanId: plan.id });
    const signed = await call('sara', 'get', `/leads/${ids.hana}`, 200);
    expect(signed).toMatchObject({ stage: 'contract_signed' });
    expect(signed.wonAt).toBeTruthy();
    expect((await call('sara', 'patch', `/leads/${ids.hana}/stage`, 409, { stage: 'contacted' })).code).toBe('LEAD_HAS_SALE');
    expect((await call('sara', 'patch', `/leads/${ids.hana}`, 409, { unitId: ids.home1 })).code).toBe('LEAD_HAS_SALE');
    expect(await unitStatus(ids.home2)).toBe('sold');
  });

  it('lets only one of two salespeople reserve the same home', async () => {
    const other = await lead('abel', { customer: { fullName: 'Racer' }, siteId: ids.tower });
    const reserve = (who: string, id: string) =>
      call(who, 'patch', `/leads/${id}/stage`, 200, { stage: 'reserved', unitId: ids.home1 }).then(() => 'reserved', (e: Error) => (/HOME_NOT_AVAILABLE/.test(e.message) ? 'refused' : e.message));
    expect((await Promise.all([reserve('abel', other.id), reserve('dawit', ids.walkIn)])).sort()).toEqual(['refused', 'reserved']);
    const holder = (await call('owner', 'get', `/leads?stage=reserved`, 200)).data;
    expect(holder).toHaveLength(1);
    ids.reservedLead = holder[0].id;
    ids.racer = other.id;
  });

  it('frees the home and clears the plans when a lead is lost', async () => {
    const who = ids.reservedLead === ids.racer ? 'abel' : 'dawit';
    await call(who, 'post', '/follow-ups', 201, { leadId: ids.reservedLead, dueAt: inHours(5) });
    expect((await call(who, 'patch', `/leads/${ids.reservedLead}/stage`, 422, { stage: 'lost' })).code).toBe('LOST_REASON_REQUIRED');
    const lost = await call(who, 'patch', `/leads/${ids.reservedLead}/stage`, 200, { stage: 'lost', lostReason: 'price', note: 'Too expensive' });
    expect(lost).toMatchObject({ lostReason: 'price', nextFollowUpAt: null, nextVisitAt: null });
    expect(await unitStatus(ids.home1)).toBe('available');
    const back = await call(who, 'patch', `/leads/${ids.reservedLead}/stage`, 200, { stage: 'contacted' });
    expect(back).toMatchObject({ lostReason: null, closedAt: null });
  });

  // ---------- hand-overs ----------

  it('hands a lead over with its plans and customer, and keeps the credit', async () => {
    const made = await lead('abel', { customer: { fullName: 'Handed Over', phone: '0933000001' }, siteId: ids.compound, nextFollowUp: { dueAt: inHours(10) } });
    await call('abel', 'post', `/leads/${made.id}/assign`, 403, { userId: ids.sara });
    const moved = await call('manager', 'post', `/leads/${made.id}/assign`, 200, { userId: ids.sara, note: 'Abel is on leave' });
    expect(moved).toMatchObject({ ownerName: 'sara', broughtInByName: 'abel' });
    await call('abel', 'get', `/leads/${made.id}`, 404);
    const seen = await call('sara', 'get', `/leads/${made.id}`, 200);
    expect(seen.followUps[0]).toMatchObject({ ownerName: 'sara', status: 'open' });
    expect(seen.canOpenCustomer).toBe(true);
    await call('sara', 'patch', `/leads/${made.id}`, 403, { broughtInById: ids.sara });
    const story = await call('sara', 'get', `/customers/${made.customerId}/timeline`, 200);
    expect(story.data[0]).toMatchObject({ type: 'assigned', body: 'Abel is on leave', meta: { from: 'abel', to: 'sara' } });
    await call('owner', 'delete', `/customers/${made.customerId}`, 409);
  });

  it('moves open work when a customer is reassigned or a person leaves, and leaves history alone', async () => {
    await call('owner', 'post', `/customers/${ids.hanaCustomer}/assign`, 200, { userId: ids.abel });
    const hers = await call('owner', 'get', `/leads?customerId=${ids.hanaCustomer}&state=all`, 200);
    expect(new Set(hers.data.map((l: { ownerName: string }) => l.ownerName))).toEqual(new Set(['abel']));
    const visits = await call('owner', 'get', `/visits?customerId=${ids.hanaCustomer}`, 200);
    for (const v of visits.data) expect(v.ownerName).toBe(v.status === 'completed' ? 'sara' : 'abel');

    const left = await call('owner', 'post', `/users/${ids.abel}/deactivate`, 200, { transferToUserId: ids.dawit });
    expect(left.transferred.leads).toBeGreaterThanOrEqual(2);
    expect(left.user.owned).toMatchObject({ customers: 0, leads: 0, followUps: 0, visits: 0 });
  });

  // ---------- report ----------

  it('reports by salesperson, site and source', async () => {
    const report = await call('owner', 'get', '/reports/leads', 200);
    expect(report.total).toMatchObject({ leads: 5, won: 1, value: 9_500_000 });
    expect(report.funnel[0].count).toBe(5);
    expect(report.funnel.map((f: { count: number }) => f.count)).toEqual([...report.funnel.map((f: { count: number }) => f.count)].sort((a, b) => b - a));
    // Sara brought Hana in and keeps the credit after both hand-overs.
    expect(report.byPerson.find((p: { name: string }) => p.name === 'sara')).toMatchObject({ broughtIn: 2, broughtInWon: 1 });
    expect(report.bySite.map((s: { name: string }) => s.name).sort()).toEqual(expect.arrayContaining(['Ayat Village', 'Sarbet Tower']));
    expect((await call('rival', 'get', '/reports/leads', 200)).total.leads).toBe(0);
    expect((await call('owner', 'get', `/reports/leads?siteId=${ids.compound}&from=2020-01-01&to=2020-02-01`, 200)).total.leads).toBe(0);
    const board = await call('owner', 'get', '/leads/board', 200);
    expect(board).toHaveLength(6);
    expect(board.find((c: { stage: string }) => c.stage === 'contract_signed')).toMatchObject({ count: 1, value: 9_500_000 });
  });

  it('has no equipment sales or rentals', async () => {
    await call('owner', 'get', '/equipment-sales', 404);
    await call('owner', 'post', '/customers', 400, { fullName: 'T', type: 'tenant' });
    await call('owner', 'post', '/properties', 400, { title: 'P', address: 'a', city: 'c', price: 1, status: 'rented' });
    const { permissions } = await call('owner', 'get', '/roles/permissions', 200);
    expect(permissions.some((p: { key: string }) => p.key.startsWith('equipment'))).toBe(false);
  });
});
