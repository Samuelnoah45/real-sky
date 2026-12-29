// End-to-end check of payment plans, reservations, sales and payments tracked from receipts,
// against a real PostgreSQL database. See docs/sales-and-payments.md, "Running the tests".
import { ReservationsService } from '../src/modules/sales/reservations.service';
import { inDays, inHours, receiptImage, TestApi } from './support';

const PRICE = 10_000_000;
const FOUR_PARTS = [
  { label: 'Down payment', percent: 20, trigger: 'on_signing' },
  { label: 'Three months in', percent: 30, trigger: 'after_signing', after: 3, unit: 'months' },
  { label: 'Roof', percent: 30, trigger: 'milestone', milestone: 'Roof finished' },
  { label: 'Keys', percent: 20, trigger: 'on_date', date: '2030-01-15' },
];

describe('Sales and payments (e2e)', () => {
  const t = new TestApi();
  const { ids } = t;
  const call = t.call.bind(t);
  const home = async (id: string) => (await call('owner', 'get', `/units/${id}`, 200)).status;
  const stageOf = async (id: string) => (await call('owner', 'get', `/leads/${id}`, 200)).stage;
  const newLead = async (who: string, fullName: string) => (await call(who, 'post', '/leads', 201, { customer: { fullName }, siteId: ids.site })).id as string;
  let references = 0;
  const transfer = (amount: number, over: object = {}) => ({ amount, method: 'bank_transfer', bank: 'CBE', reference: `FT${++references}`, paidOn: inDays(0), ...over });
  const pay = (who: string, target: object, amount: number, status = 201, over: object = {}) => t.upload(who, '/payments', status, { ...target, ...transfer(amount, over) } as never, receiptImage());

  beforeAll(async () => {
    await t.start();
    await t.register('owner', 'Bole Homes');
    await t.register('rival', 'Other Homes');
    ids.branch = (await call('owner', 'post', '/branches', 201, { name: 'Bole', code: 'BOLE' })).id;
    ids.team = (await call('owner', 'post', '/teams', 201, { name: 'Team A', branchId: ids.branch })).id;
    await t.join('owner', 'boss', 'branch_manager', { branchId: ids.branch });
    await t.join('owner', 'manager', 'sales_manager', { teamId: ids.team });
    await t.join('owner', 'abel', 'sales_agent', { teamId: ids.team });
    await t.join('owner', 'sara', 'sales_agent', { teamId: ids.team });
    await t.join('owner', 'finance', 'finance_officer');
    await t.join('owner', 'desk', 'front_desk', { branchId: ids.branch });
    const site = await call('owner', 'post', '/sites', 201, { name: 'Sarbet Tower', code: 'SAR', kind: 'building', floorsAbove: 3 });
    ids.site = site.id;
    ids.block = site.buildings[0].id;
    const { unitTypes } = await call('owner', 'post', `/sites/${site.id}/unit-types`, 201, { name: '2 bedroom', kind: 'apartment', bedrooms: 2, price: PRICE });
    await call('owner', 'post', `/buildings/${ids.block}/units`, 201, { fromFloor: 1, toFloor: 3, unitTypeIds: [unitTypes[0].id, unitTypes[0].id, unitTypes[0].id] });
    const { data } = await call('owner', 'get', `/units?siteId=${site.id}`, 200);
    data.forEach((u: { id: string }, i: number) => (ids[`home${i + 1}`] = u.id));
    ids.otherSite = (await call('owner', 'post', '/sites', 201, { name: 'Ayat', code: 'AYAT', kind: 'compound' })).id;
  }, 30_000);

  afterAll(() => t.stop());

  // ---------- plans ----------

  it('lets a company build its own payment plans', async () => {
    const plan = await call('finance', 'post', '/payment-plans', 201, { name: 'Four parts', stages: FOUR_PARTS });
    ids.plan = plan.id;
    expect(plan.stages[0]).toEqual({ label: 'Down payment', percent: 20, trigger: 'on_signing' });
    expect((await call('owner', 'post', '/payment-plans', 409, { name: 'Four parts', stages: FOUR_PARTS })).code).toBe('PLAN_NAME_TAKEN');
    expect((await call('owner', 'post', '/payment-plans', 422, { name: 'Short', stages: FOUR_PARTS.slice(1) })).code).toBe('PLAN_NOT_100');
    expect((await call('owner', 'post', '/payment-plans', 422, { name: 'No date', stages: [{ label: 'x', percent: 100, trigger: 'on_date' }] })).code).toBe('STAGE_INCOMPLETE');
    await call('owner', 'post', '/payment-plans', 400, { name: 'Empty', stages: [] });
    await call('sara', 'post', '/payment-plans', 403, { name: 'Mine', stages: FOUR_PARTS });
    ids.otherPlan = (await call('owner', 'post', '/payment-plans', 201, { name: 'Ayat only', siteId: ids.otherSite, stages: [{ label: 'All', percent: 100, trigger: 'on_signing' }] })).id;
    ids.offPlan = (await call('owner', 'post', '/payment-plans', 201, { name: 'Old', isActive: false, stages: [{ label: 'All', percent: 100, trigger: 'on_signing' }] })).id;
    expect((await call('sara', 'get', '/payment-plans', 200)).map((p: { name: string }) => p.name)).toEqual(['Ayat only', 'Four parts', 'Old']);
    expect(await call('rival', 'get', '/payment-plans', 200)).toEqual([]);
    await call('rival', 'patch', `/payment-plans/${ids.plan}`, 404, { name: 'Stolen' });
    await call('desk', 'get', '/payment-plans', 403);
    const preview = await call('sara', 'post', '/payment-plans/preview', 200, { stages: FOUR_PARTS, price: PRICE, signedOn: '2027-01-31' });
    expect(preview.map((p: { amount: number; dueOn: string }) => [p.amount, p.dueOn])).toEqual([[2_000_000, '2027-01-31'], [3_000_000, '2027-04-30'], [3_000_000, null], [2_000_000, '2030-01-15']]);
  });

  // ---------- reservations ----------

  it("reserves a home on the company's own time and fee", async () => {
    await call('owner', 'patch', '/company', 200, { settings: { reservationDays: 3, reservationFee: 50_000 } });
    ids.hana = await newLead('sara', 'Hana');
    await call('sara', 'patch', `/leads/${ids.hana}/stage`, 200, { stage: 'reserved', unitId: ids.home1 });
    const { data } = await call('sara', 'get', `/reservations?leadId=${ids.hana}`, 200);
    ids.held = data[0].id;
    expect(data[0]).toMatchObject({ status: 'active', feeAmount: 50_000, price: PRICE, paidAmount: 0, timeUp: false, unit: { code: '0101' }, ownerName: 'sara' });
    const days = (new Date(data[0].expiresAt).getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(3);
    expect(days).toBeLessThan(4);
    expect(await home(ids.home1)).toBe('reserved');
    // More time, or another fee, is a manager's to give.
    await call('sara', 'patch', `/reservations/${ids.held}`, 403, { expiresAt: inHours(500) });
    expect((await call('manager', 'patch', `/reservations/${ids.held}`, 200, { expiresAt: inHours(240) })).expiresAt).toBeTruthy();
    await call('manager', 'patch', `/reservations/${ids.held}`, 400, { expiresAt: inHours(-1) });
    await call('abel', 'get', `/reservations/${ids.held}`, 404);
    await call('rival', 'get', `/reservations/${ids.held}`, 404);
    // Switching homes takes the reservation along.
    await call('sara', 'patch', `/leads/${ids.hana}`, 200, { unitId: ids.home2 });
    expect((await call('sara', 'get', `/reservations/${ids.held}`, 200)).unit.code).toBe('0102');
    await call('sara', 'patch', `/leads/${ids.hana}`, 200, { unitId: ids.home1 });
  });

  it('frees a home whose time ran out, unless money came in', async () => {
    const [empty, paid] = [await newLead('abel', 'No Money'), await newLead('abel', 'Paid Fee')];
    await call('abel', 'post', '/reservations', 403, { leadId: empty, unitId: ids.home8, expiresAt: inHours(900) });
    const a = await call('abel', 'post', '/reservations', 201, { leadId: empty, unitId: ids.home8, notes: 'Calls back Friday' });
    expect(a.notes).toBe('Calls back Friday');
    const b = await call('abel', 'post', '/reservations', 201, { leadId: paid, unitId: ids.home9 });
    const fee = await pay('abel', { reservationId: b.id }, 50_000);
    await t.db.query(`UPDATE reservations SET expires_at = now() - interval '1 minute' WHERE id = ANY($1)`, [[a.id, b.id]]);

    expect(await t.app.get(ReservationsService).expireDue()).toBe(1);
    expect([await home(ids.home8), await stageOf(empty)]).toEqual(['available', 'contacted']);
    const story = await call('abel', 'get', `/leads/${empty}/activities`, 200);
    expect(story.data.find((h: { type: string }) => h.type === 'reservation')).toMatchObject({ userName: null, meta: { event: 'expired' } });
    expect(await call('abel', 'get', `/reservations/${b.id}`, 200)).toMatchObject({ status: 'active', timeUp: true, waitingAmount: 50_000 });

    // With a receipt waiting it can't be let go; once finance sends it back it can.
    expect((await call('abel', 'patch', `/leads/${paid}/stage`, 409, { stage: 'lost', lostReason: 'price' })).code).toBe('RECEIPTS_WAITING');
    await call('finance', 'post', `/payments/${fee.id}/reject`, 200, { reason: 'Not our account' });
    expect((await call('abel', 'post', `/reservations/${b.id}/cancel`, 200, { reason: 'Changed their mind', lostReason: 'not_ready' })).status).toBe('cancelled');
    expect([await home(ids.home9), await stageOf(paid)]).toEqual(['available', 'lost']);
    expect((await call('abel', 'post', `/reservations/${b.id}/cancel`, 409, { reason: 'Again' })).code).toBe('RESERVATION_ENDED');
    // Homes and leads with money on record stay.
    expect((await call('owner', 'delete', `/units/${ids.home9}`, 409)).code).toBe('UNIT_HAS_HISTORY');
    expect((await call('owner', 'delete', `/leads/${paid}`, 409)).code).toBe('LEAD_HAS_MONEY');
  });

  // ---------- selling ----------

  it('turns a reservation into a sale with its schedule, and counts the fee', async () => {
    const fee = await pay('sara', { reservationId: ids.held }, 50_000);
    await call('finance', 'post', `/payments/${fee.id}/confirm`, 200);
    // The price changed after the home was reserved. The buyer keeps the old one.
    await call('owner', 'patch', `/units/${ids.home1}`, 200, { price: 12_000_000 });

    await call('sara', 'post', '/sales', 400, { leadId: ids.hana });
    expect((await call('sara', 'post', '/sales', 400, { leadId: ids.hana, paymentPlanId: ids.otherPlan })).code).toBe('PLAN_OTHER_SITE');
    expect((await call('sara', 'post', '/sales', 400, { leadId: ids.hana, paymentPlanId: ids.offPlan })).code).toBe('PLAN_INACTIVE');
    expect((await call('sara', 'post', '/sales', 403, { leadId: ids.hana, paymentPlanId: ids.plan, finalPrice: 9_000_000 })).code).toBe('TERMS_NEED_MANAGER');
    expect((await call('sara', 'post', '/sales', 403, { leadId: ids.hana, stages: FOUR_PARTS })).code).toBe('TERMS_NEED_MANAGER');
    await call('sara', 'post', '/sales', 400, { leadId: ids.hana, paymentPlanId: ids.plan, signedOn: inDays(2) });
    await call('abel', 'post', '/sales', 404, { leadId: ids.hana, paymentPlanId: ids.plan });
    await call('finance', 'post', '/sales', 403, { leadId: ids.hana, paymentPlanId: ids.plan });

    const sale = await call('sara', 'post', '/sales', 201, { leadId: ids.hana, paymentPlanId: ids.plan, signedOn: inDays(-10), contractNumber: 'BH-001' });
    ids.sale = sale.id;
    expect(sale).toMatchObject({ status: 'paying', listPrice: PRICE, finalPrice: PRICE, discountAmount: 0, paidAmount: 50_000, leftAmount: 9_950_000, overdueAmount: 1_950_000, planName: 'Four parts', soldByName: 'sara', nextDueOn: inDays(-10) });
    expect(sale.installments.map((i: { amount: number; paidAmount: number; status: string }) => [i.amount, i.paidAmount, i.status])).toEqual([[2_000_000, 50_000, 'overdue'], [3_000_000, 0, 'upcoming'], [3_000_000, 0, 'waiting'], [2_000_000, 0, 'upcoming']]);
    expect(sale.can).toEqual({ update: false, changeTerms: false, cancel: false, record: true });
    expect([await home(ids.home1), await stageOf(ids.hana)]).toEqual(['sold', 'paying']);
    expect((await call('sara', 'get', `/reservations/${ids.held}`, 200)).status).toBe('converted');
    expect((await call('sara', 'post', '/sales', 409, { leadId: ids.hana, paymentPlanId: ids.plan })).code).toBe('LEAD_HAS_SALE');
    // Changing the plan later doesn't touch the signed sale.
    await call('owner', 'patch', `/payment-plans/${ids.plan}`, 200, { stages: [{ label: 'All', percent: 100, trigger: 'on_signing' }] });
    expect((await call('sara', 'get', `/sales/${ids.sale}`, 200)).installments).toHaveLength(4);
    await call('owner', 'patch', `/payment-plans/${ids.plan}`, 200, { stages: FOUR_PARTS });
  });

  it('lets a manager give another price and a schedule for one buyer', async () => {
    const lead = await newLead('abel', 'Special Terms');
    const sale = await call('boss', 'post', '/sales', 201, { leadId: lead, unitId: ids.home2, finalPrice: 9_000_000, stages: [{ label: 'Half', percent: 50, trigger: 'on_signing' }, { label: 'Rest', percent: 50, trigger: 'after_signing', after: 60, unit: 'days' }] });
    ids.special = sale.id;
    expect(sale).toMatchObject({ discountAmount: 1_000_000, finalPrice: 9_000_000, planName: 'Made for this buyer', ownerName: 'abel', status: 'contract_signed' });
    // The salesperson still sees and follows their buyer.
    await call('abel', 'get', `/sales/${sale.id}`, 200);

    const rows = [{ label: 'First', amount: 4_000_000, dueOn: inDays(5) }, { label: 'Second', amount: 5_000_000, milestone: 'Roof finished' }];
    await call('abel', 'patch', `/sales/${sale.id}/schedule`, 403, { installments: rows, reason: 'x' });
    expect((await call('boss', 'patch', `/sales/${sale.id}/schedule`, 422, { installments: rows.slice(1), reason: 'x' })).code).toBe('SCHEDULE_NOT_PRICE');
    expect((await call('boss', 'patch', `/sales/${sale.id}/schedule`, 422, { installments: [{ label: 'All', amount: 9_000_000 }], reason: 'x' })).code).toBe('STAGE_INCOMPLETE');
    expect((await call('boss', 'patch', `/sales/${sale.id}/schedule`, 200, { installments: rows, reason: 'Paid abroad, needs more time' })).installments.map((i: { status: string }) => i.status)).toEqual(['upcoming', 'waiting']);
  });

  // ---------- receipts ----------

  it('counts a payment only after finance has checked the receipt', async () => {
    const made = await pay('sara', { saleId: ids.sale }, 2_500_000, 201, { reference: 'ft 24 abc' });
    ids.payment = made.id;
    expect(made).toMatchObject({ status: 'pending_confirmation', reference: 'FT24ABC', uploadedByName: 'sara', unit: { code: '0101' }, receipts: [{ mimeType: 'image/png' }] });
    expect(JSON.stringify(made)).not.toMatch(/storageKey|sha256/);
    expect(await call('sara', 'get', `/sales/${ids.sale}`, 200)).toMatchObject({ paidAmount: 50_000, waitingAmount: 2_500_000 });
    for (const who of ['sara', 'manager', 'boss']) await call(who, 'post', `/payments/${made.id}/confirm`, 403);
    await call('rival', 'post', `/payments/${made.id}/confirm`, 404);
    expect((await call('finance', 'get', '/payments?status=pending_confirmation', 200)).data.map((p: { id: string }) => p.id)).toEqual([made.id]);

    expect(await call('finance', 'post', `/payments/${made.id}/confirm`, 200)).toMatchObject({ status: 'confirmed', checkedByName: 'finance' });
    expect((await call('finance', 'post', `/payments/${made.id}/confirm`, 409)).code).toBe('ALREADY_CHECKED');
    const sale = await call('sara', 'get', `/sales/${ids.sale}`, 200);
    // 2,550,000 fills the first part and starts the next one that is due.
    expect(sale).toMatchObject({ paidAmount: 2_550_000, waitingAmount: 0, overdueAmount: 0, leftAmount: 7_450_000 });
    expect(sale.installments.map((i: { paidAmount: number; status: string }) => [i.paidAmount, i.status])).toEqual([[2_000_000, 'paid'], [550_000, 'partially_paid'], [0, 'waiting'], [0, 'upcoming']]);
  });

  it('sends a wrong receipt back to the salesperson, who corrects it', async () => {
    const made = await pay('sara', { saleId: ids.sale }, 900_000);
    await call('finance', 'post', `/payments/${made.id}/reject`, 400, {});
    expect(await call('finance', 'post', `/payments/${made.id}/reject`, 200, { reason: 'The amount says 90,000' })).toMatchObject({ status: 'rejected', rejectedReason: 'The amount says 90,000' });
    expect((await call('sara', 'get', '/payments/summary', 200)).sentBack).toEqual({ count: 1, amount: 900_000 });
    expect((await call('sara', 'get', `/payments/${made.id}`, 200)).canCorrect).toBe(true);
    await t.upload('abel', `/payments/${made.id}/resubmit`, 404, { amount: 90_000 });
    const again = await t.upload('sara', `/payments/${made.id}/resubmit`, 200, { amount: 90_000 }, receiptImage());
    expect(again).toMatchObject({ status: 'pending_confirmation', amount: 90_000, rejectedReason: null, reference: made.reference });
    expect(again.receipts).toHaveLength(2);
    await t.upload('sara', `/payments/${made.id}/resubmit`, 409, { amount: 1 });
    await call('finance', 'post', `/payments/${made.id}/confirm`, 200);
    expect((await call('sara', 'get', `/sales/${ids.sale}`, 200)).paidAmount).toBe(2_640_000);
  });

  it('counts a receipt once', async () => {
    const target = { saleId: ids.sale };
    const image = receiptImage();
    const first = await t.upload('sara', '/payments', 201, { ...target, ...transfer(1_000) }, image);
    // The same picture, or the same bank and number typed another way.
    expect((await t.upload('sara', '/payments', 409, { ...target, ...transfer(1_000) }, image)).code).toBe('RECEIPT_ALREADY_USED');
    expect((await t.upload('abel', '/payments', 409, { saleId: ids.special, ...transfer(1_000, { bank: 'cbe', reference: ` ${first.reference.toLowerCase()}` }) }, receiptImage())).code).toBe('RECEIPT_ALREADY_USED');
    // The same number at another bank is allowed, and finance is told.
    const twin = await t.upload('sara', '/payments', 201, { ...target, ...transfer(1_000, { bank: 'Awash Bank', reference: first.reference }) }, receiptImage());
    expect((await call('finance', 'get', `/payments/${twin.id}`, 200)).sameReference).toBe(true);
    // Another company can have the same number.
    const race = { ...target, ...transfer(500) };
    const send = () => t.upload('sara', '/payments', 201, race, receiptImage()).then(() => 'saved', (e: Error) => (/RECEIPT_ALREADY_USED/.test(e.message) ? 'refused' : e.message));
    expect((await Promise.all([send(), send(), send()])).sort()).toEqual(['refused', 'refused', 'saved']);
    // A receipt that was sent back is free to use where it belongs.
    await call('finance', 'post', `/payments/${first.id}/reject`, 200, { reason: 'Wrong buyer' });
    await t.upload('abel', '/payments', 201, { saleId: ids.special, ...transfer(1_000, { reference: first.reference }) }, image);
    expect((await t.upload('sara', `/payments/${first.id}/resubmit`, 409, {})).code).toBe('RECEIPT_ALREADY_USED');
  });

  it('refuses payments that make no sense', async () => {
    const target = { saleId: ids.sale };
    expect((await t.upload('sara', '/payments', 400, { ...target, ...transfer(1_000) })).code).toBe('RECEIPT_REQUIRED');
    expect((await t.upload('sara', '/payments', 400, { ...target, ...transfer(1_000) }, { content: Buffer.from('<html><script>alert(1)</script></html>'), name: 'receipt.png' })).code).toBe('FILE_TYPE');
    await t.upload('sara', '/payments', 413, { ...target, ...transfer(1_000) }, { content: Buffer.concat([receiptImage().content, Buffer.alloc(10 * 1024 * 1024)]) });
    expect((await pay('sara', target, 50_000_000, 422)).code).toBe('MORE_THAN_LEFT');
    await pay('sara', target, -5, 400);
    await pay('sara', target, 100, 400, { paidOn: inDays(3) });
    expect((await pay('sara', target, 100, 422, { reference: '' })).code).toBe('REFERENCE_REQUIRED');
    await pay('sara', target, 100, 201, { method: 'cash', bank: '', reference: '' });
    await pay('sara', {}, 100, 400);
    await pay('abel', target, 100, 404);
    await pay('rival', target, 100, 404);
    await pay('desk', target, 100, 403);
  });

  it('opens a receipt only for people who may see the payment', async () => {
    const { receipts } = await call('sara', 'get', `/payments/${ids.payment}`, 200);
    const path = `/payments/${ids.payment}/receipts/${receipts[0].id}`;
    for (const who of ['sara', 'manager', 'boss', 'finance', 'owner']) {
      const res = await t.download(who, path);
      expect([who, res.status, res.headers['content-type'], res.headers['cache-control'], res.headers['x-content-type-options']]).toEqual([who, 200, 'image/png', 'private, no-store', 'nosniff']);
      expect((res.body as Buffer).toString('latin1')).toContain('test receipt');
    }
    const refused = await Promise.all([t.download('abel', path), t.download('rival', path), t.download('desk', path), t.download(null, path)]);
    expect(refused.map((r) => r.status)).toEqual([404, 404, 403, 401]);
    // A receipt can't be reached through another payment.
    const other = (await call('finance', 'get', `/payments?saleId=${ids.special}`, 200)).data[0];
    expect((await t.download('finance', `/payments/${other.id}/receipts/${receipts[0].id}`)).status).toBe(404);
  });

  it('undoes a confirmed payment without deleting it', async () => {
    await call('sara', 'post', `/payments/${ids.payment}/reverse`, 403, { reason: 'x' });
    expect((await call('finance', 'post', `/payments/${ids.payment}/reverse`, 200, { reason: 'The bank returned it' })).status).toBe('reversed');
    await call('finance', 'post', `/payments/${ids.payment}/reverse`, 409, { reason: 'Twice' });
    expect((await call('sara', 'get', `/sales/${ids.sale}`, 200)).paidAmount).toBe(140_000);
    const { data } = await call('finance', 'get', `/payments?saleId=${ids.sale}&status=confirmed`, 200);
    const undo = data.find((p: { reversesPaymentId: string }) => p.reversesPaymentId === ids.payment);
    expect(undo).toMatchObject({ amount: -2_500_000, note: 'The bank returned it' });
    expect((await call('finance', 'post', `/payments/${undo.id}/reverse`, 409, { reason: 'x' })).code).toBe('IS_REVERSAL');
  });

  // ---------- what is owed ----------

  it('gives everyone in a building a due date when it reaches a stage', async () => {
    const waiting = await call('finance', 'get', '/milestones', 200);
    expect(waiting).toEqual([{ siteId: ids.site, siteName: 'Sarbet Tower', buildingId: ids.block, buildingName: 'Sarbet Tower', milestone: 'Roof finished', installments: 2, amount: 8_000_000 }]);
    await call('sara', 'post', '/milestones/reached', 403, { siteId: ids.site, buildingId: ids.block, milestone: 'Roof finished', dueOn: inDays(20) });
    await call('rival', 'post', '/milestones/reached', 404, { siteId: ids.site, buildingId: ids.block, milestone: 'Roof finished', dueOn: inDays(20) });
    expect(await call('finance', 'post', '/milestones/reached', 200, { siteId: ids.site, buildingId: ids.block, milestone: 'roof finished', dueOn: inDays(20) })).toEqual({ sales: 2 });
    expect(await call('finance', 'get', '/milestones', 200)).toEqual([]);
    await call('finance', 'post', '/milestones/reached', 404, { siteId: ids.site, buildingId: ids.block, milestone: 'Roof finished', dueOn: inDays(20) });
    const { installments } = await call('sara', 'get', `/sales/${ids.sale}`, 200);
    expect(installments[2]).toMatchObject({ dueOn: inDays(20), status: 'upcoming' });
  });

  it('shows who owes what, inside each person\'s reach', async () => {
    const overdue = await call('finance', 'get', '/installments?view=overdue', 200);
    expect(overdue.data).toHaveLength(1);
    expect(overdue.data[0]).toMatchObject({ label: 'Down payment', leftAmount: 1_860_000, customer: { fullName: 'Hana' }, unit: { code: '0101' }, ownerName: 'sara' });
    expect((await call('abel', 'get', '/installments?view=overdue', 200)).meta.total).toBe(0);
    expect((await call('abel', 'get', '/installments?view=soon', 200)).data.map((i: { label: string }) => i.label)).toEqual(['First', 'Second']);
    expect(await call('finance', 'get', '/sales/summary', 200)).toMatchObject({ sales: 2, sold: 19_000_000, paid: 140_000, left: 18_860_000, overdue: 1_860_000, overdueSales: 1, dueSoon: 12_000_000 });
    expect(await call('sara', 'get', '/sales/summary', 200)).toMatchObject({ sales: 1, sold: PRICE });
    expect(await call('rival', 'get', '/sales/summary', 200)).toMatchObject({ sales: 0, sold: 0, left: 0 });
    expect((await call('finance', 'get', '/sales?view=overdue&q=hana', 200)).data.map((s: { id: string }) => s.id)).toEqual([ids.sale]);
    expect((await call('finance', 'get', '/reports/leads', 200)).total).toMatchObject({ won: 2, value: 19_000_000 });
  });

  // ---------- ending ----------

  it('finishes a sale when everything is paid, and hands the home over', async () => {
    const lead = await newLead('abel', 'Pays At Once');
    const sale = await call('boss', 'post', '/sales', 201, { leadId: lead, unitId: ids.home3, stages: [{ label: 'All', percent: 100, trigger: 'on_signing' }] });
    const part = await pay('abel', { saleId: sale.id }, 6_000_000);
    const rest = await pay('abel', { saleId: sale.id }, 4_000_000);
    expect((await pay('abel', { saleId: sale.id }, 1, 422)).code).toBe('MORE_THAN_LEFT');
    await Promise.all([part, rest].map((p) => call('finance', 'post', `/payments/${p.id}/confirm`, 200)));
    expect(await call('abel', 'get', `/sales/${sale.id}`, 200)).toMatchObject({ status: 'completed', leftAmount: 0, nextDueOn: null, paidAmount: PRICE });
    await call('abel', 'post', `/sales/${sale.id}/hand-over`, 403, { handedOverOn: inDays(0) });
    await call('manager', 'post', `/sales/${sale.id}/hand-over`, 400, { handedOverOn: inDays(1) });
    expect((await call('manager', 'post', `/sales/${sale.id}/hand-over`, 200, { handedOverOn: inDays(0) })).handedOverOn).toBe(inDays(0));
    expect(await stageOf(lead)).toBe('handed_over');
    expect((await call('boss', 'post', `/sales/${sale.id}/cancel`, 409, { reason: 'x' })).code).toBe('ALREADY_HANDED_OVER');
    await call('manager', 'post', `/sales/${sale.id}/hand-over`, 200, { handedOverOn: null });
    expect(await stageOf(lead)).toBe('paying');
  });

  it('cancels a sale, frees the home and keeps the money on record', async () => {
    await call('manager', 'post', `/sales/${ids.sale}/cancel`, 403, { reason: 'x' });
    expect((await call('boss', 'post', `/sales/${ids.sale}/cancel`, 409, { reason: 'Moved abroad' })).code).toBe('RECEIPTS_WAITING');
    const { data } = await call('finance', 'get', `/payments?saleId=${ids.sale}&status=pending_confirmation`, 200);
    for (const p of data) await call('finance', 'post', `/payments/${p.id}/reject`, 200, { reason: 'Sale ending' });
    expect(await call('boss', 'post', `/sales/${ids.sale}/cancel`, 200, { reason: 'Moved abroad', lostReason: 'other' })).toMatchObject({ status: 'cancelled', paidAmount: 140_000, leftAmount: 0, overdueAmount: 0 });
    expect([await home(ids.home1), await stageOf(ids.hana)]).toEqual(['available', 'lost']);
    await pay('sara', { saleId: ids.sale }, 100, 409);
    expect((await call('sara', 'post', '/sales', 409, { leadId: ids.hana, paymentPlanId: ids.plan })).code).toBe('LEAD_LOST');
    // The home can be sold again, at today's price.
    const lead = await newLead('sara', 'Next Buyer');
    expect(await call('sara', 'post', '/sales', 201, { leadId: lead, unitId: ids.home1, paymentPlanId: ids.plan })).toMatchObject({ finalPrice: 12_000_000 });
  });

  it('sells a home to only one of two buyers at the same moment', async () => {
    const leads = [await newLead('abel', 'Racer One'), await newLead('sara', 'Racer Two')];
    const sell = (who: string, leadId: string) => call(who, 'post', '/sales', 201, { leadId, unitId: ids.home4, paymentPlanId: ids.plan }).then(() => 'sold', (e: Error) => (/HOME_NOT_AVAILABLE/.test(e.message) ? 'refused' : e.message));
    expect((await Promise.all([sell('abel', leads[0]), sell('sara', leads[1])])).sort()).toEqual(['refused', 'sold']);
  });

  it('hands running sales and their payments to whoever takes over', async () => {
    const before = (await call('owner', 'get', `/payments?saleId=${ids.special}`, 200)).meta.total;
    expect(before).toBeGreaterThan(0);
    const left = await call('owner', 'post', `/users/${ids.abel}/deactivate`, 200, { transferToUserId: ids.sara });
    expect(left.transferred.sales).toBeGreaterThanOrEqual(2);
    expect(await call('sara', 'get', `/sales/${ids.special}`, 200)).toMatchObject({ ownerName: 'sara', soldByName: 'abel' });
    expect((await call('sara', 'get', `/payments?saleId=${ids.special}`, 200)).meta.total).toBe(before);
  });
});
