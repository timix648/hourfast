// The money rules of the engine, against stand-in Fiber nodes and a controlled clock. No real node is ever called.
// node --test --experimental-test-module-mocks test/engine.mjs
import { test, mock } from 'node:test'; import assert from 'node:assert/strict'; import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, mkdirSync } from 'node:fs'; import { tmpdir } from 'node:os';
const dir = mkdtempSync(tmpdir() + '/hourfast-'); mkdirSync(dir + '/secrets'); process.env.HOURFAST_NODES = dir;
const H = 3600000;

// A desk (D), a demo firm node (E) and a worker's phone, modelled from what the real nodes report.
const sim = { invoices: new Map(), firmPays: new Map(), deskPays: new Map(), secrets: new Map(), phoneOn: true, firmFails: false, calls: [] };
mock.module('../nodes.mjs', { namedExports: {
  units: x => x, ms: h => h * H, lspKey: async () => 'lsp', UDT: {},
  invoice: async (n, h) => sim.invoices.get(h) ?? null,
  payment: async (n, h) => (n === 'E' ? sim.firmPays : sim.deskPays).get(h) ?? null,
  rpc: async (n, m, p) => { sim.calls.push(n + '.' + m);
    if (n === 'D' && m === 'new_invoice') { const i = { status: 'Open', invoice_address: 'hold:' + p.payment_hash, invoice: { amount: p.amount } }; sim.invoices.set(p.payment_hash, i); return i; }
    if (n === 'E' && m === 'send_payment') { const h = p.invoice.slice(5); if (sim.firmFails) { sim.firmPays.set(h, { status: 'Failed' }); return {}; } sim.invoices.get(h).status = 'Received'; sim.firmPays.set(h, { status: 'Inflight' }); return {}; }
    if (n === 'D' && m === 'send_payment' && sim.unreachable) { const h = p.invoice.slice(7); sim.deskPays.set(h, { status: 'Failed', failed_error: 'Build payment route error: Failed to build route, PathFind error: no path found' }); return {}; }
    if (n === 'D' && m === 'send_payment') { const h = p.invoice.slice(7); sim.deskPays.set(h, sim.phoneOn ? { status: 'Success', payment_preimage: sim.secrets.get(h) } : { status: 'Inflight' }); return {}; }
    if (n === 'D' && m === 'settle_invoice' && sim.loseSettle) { sim.loseSettle--; return {}; }
    if (n === 'D' && m === 'settle_invoice') { const i = sim.invoices.get(p.payment_hash); assert.equal('0x' + createHash('sha256').update(Buffer.from(p.payment_preimage.slice(2), 'hex')).digest('hex'), p.payment_hash, 'settled with the right secret'); i.status = 'Paid'; sim.firmPays.get(p.payment_hash).status = 'Success'; return {}; }
    if (n === 'D' && m === 'cancel_invoice') { const i = sim.invoices.get(p.payment_hash); i.status = 'Cancelled'; const f = sim.firmPays.get(p.payment_hash); if (f) f.status = 'Failed'; return {}; }
    if (n === 'D' && m === 'list_channels') return { channels: [] };
    throw Error('unexpected ' + n + '.' + m); } } });
const { Engine, items } = await import('../engine.mjs');

// The same state changes the API makes for each action.
function setup(o = {}) {
  const shifts = new Map(), events = [];
  const store = { get: id => shifts.get(id), save: s => shifts.set(s.id, s), active: () => [...shifts.values()].filter(s => !s.closed).map(s => s.id) };
  const engine = new Engine(store, (s, kind) => { events.push(kind); s.events.push({ kind }); store.save(s); });
  const blockMs = o.blockMs ?? H, n = o.blocks ?? 2, now = Date.now();
  const s = { id: 'sh_t', firm: { id: 'firm_demo' }, state: 'PROPOSED', createdAt: new Date(now).toISOString(), startsAt: new Date(now + (o.startsIn ?? H)).toISOString(), cutoffMinutes: o.cutoff ?? 120, blockMs, demoBlockSeconds: null, lockMode: o.rolling ? 'rolling' : 'all', events: [],
    blocks: Array.from({ length: n }, (_, i) => ({ i, payCents: 2400, feeCents: 72, state: 'PROPOSED' })), trip: { i: n, trip: true, payCents: 1200, feeCents: 36, state: 'PROPOSED' } };
  store.save(s);
  const run = async (times = 3) => { for (let k = 0; k < times; k++) await engine.one(s.id); };
  return { s, store, events, run,
    accept() { items(s).forEach(b => { const secret = '0x' + randomBytes(32).toString('hex'); b.hash = '0x' + createHash('sha256').update(Buffer.from(secret.slice(2), 'hex')).digest('hex'); sim.secrets.set(b.hash, secret); }); s.worker = { name: 'Test' }; s.state = 'ACCEPTED'; },
    async setAside() { s.state = 'SETTING_ASIDE'; s.askedAt = Date.now(); await run(); },
    clockIn() { s.state = 'IN_PROGRESS'; s.clockedInAt = Date.now(); s.firstDueAt = s.clockedInAt + blockMs; },
    phoneInvoices() { items(s).forEach(b => { if (['STARTED', 'DUE', 'SET_ASIDE'].includes(b.state)) b.workerInvoice = 'worker:' + b.hash; }); },
    cancel() { const late = Date.parse(s.startsAt) - Date.now() < s.cutoffMinutes * 60000, funded = s.state === 'SET_ASIDE'; s.state = late ? 'CANCELLED_LATE' : 'CANCELLED_EARLY'; if (late) s.firstDueAt = Date.now(); if (late && !funded) s.lateUnfunded = true; },
    arrived() { s.arrivedAt = Date.now(); },
    states: () => items(s).map(b => b.state).join(',') };
}
const clock = t => { mock.timers.tick(t); };
const fresh = () => { sim.unreachable = false; sim.invoices.clear(); sim.firmPays.clear(); sim.deskPays.clear(); sim.secrets.clear(); sim.phoneOn = true; sim.firmFails = false; sim.calls = []; mock.timers.reset(); mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 16, 12) }); };

test('full shift: every block is paid to the worker and collected from the firm; trip pay goes back', async () => {
  fresh(); const x = setup(); x.accept(); await x.setAside(); assert.equal(x.s.state, 'SET_ASIDE');
  x.clockIn(); clock(1); await x.run(); x.phoneInvoices(); clock(H); await x.run(); x.phoneInvoices(); clock(H); await x.run(5);
  assert.equal(x.states(), 'CLAIMED,CLAIMED,RETURNED'); assert.equal(x.s.state, 'DONE'); assert.ok(x.s.closed);
  assert.ok(x.s.blocks.every(b => b.preimage), 'each paid block keeps the secret the phone revealed');
});

test('late cancel after pay was set aside: the trip pay goes to the worker, everything else back to the firm', async () => {
  fresh(); const x = setup({ startsIn: H }); x.accept(); await x.setAside(); x.cancel(); assert.equal(x.s.state, 'CANCELLED_LATE');
  await x.run(); x.phoneInvoices(); await x.run(5);
  assert.equal(x.states(), 'RETURNED,RETURNED,CLAIMED');
});

test('early cancel: nothing is owed, every hold goes back', async () => {
  fresh(); const x = setup({ startsIn: 5 * H, cutoff: 120 }); x.accept(); await x.setAside(); x.cancel(); assert.equal(x.s.state, 'CANCELLED_EARLY');
  await x.run(); assert.equal(x.states(), 'RETURNED,RETURNED,RETURNED'); assert.ok(x.s.closed);
});

test('late cancel before pay was set aside: nothing was locked, so nothing moves, but it is marked', async () => {
  fresh(); const x = setup({ startsIn: H }); x.accept(); x.cancel(); await x.run();
  assert.equal(x.s.lateUnfunded, true); assert.equal(sim.calls.filter(c => c.includes('send_payment')).length, 0);
});

test('nobody turns up: after the first block everything goes back to the firm', async () => {
  fresh(); const x = setup({ startsIn: H }); x.accept(); await x.setAside(); clock(2 * H + 1); await x.run();
  assert.equal(x.s.state, 'NO_SHOW'); assert.equal(x.states(), 'RETURNED,RETURNED,RETURNED');
});

test('worker at the door but kept out: 15 minutes after the start the trip pay is owed and paid', async () => {
  fresh(); const x = setup({ startsIn: H }); x.accept(); await x.setAside(); clock(H - 60000); x.arrived(); clock(17 * 60000); await x.run();
  assert.equal(x.s.state, 'CANCELLED_LATE'); assert.equal(x.s.notLetIn, true); x.phoneInvoices(); await x.run(5);
  assert.equal(x.s.trip.state, 'CLAIMED'); assert.equal(x.s.blocks.map(b => b.state).join(','), 'RETURNED,RETURNED');
});

test('firm ends early: the block that started is paid, later blocks go back', async () => {
  fresh(); const x = setup({ blocks: 3 }); x.accept(); await x.setAside(); x.clockIn(); clock(1); await x.run();
  clock(H / 2); x.s.endedEarlyAt = Date.now(); clock(H / 2); await x.run(); x.phoneInvoices(); await x.run(5);
  assert.equal(x.s.blocks.map(b => b.state).join(','), 'CLAIMED,RETURNED,RETURNED');
});

test('phone off: the pay waits, and is collected once the phone takes it', async () => {
  fresh(); const x = setup({ blocks: 1 }); x.accept(); await x.setAside(); x.clockIn(); clock(1); await x.run(); x.phoneInvoices();
  sim.phoneOn = false; clock(H); await x.run(3); assert.equal(x.s.blocks[0].state, 'PAYING');
  const h = x.s.blocks[0].hash; sim.deskPays.set(h, { status: 'Success', payment_preimage: sim.secrets.get(h) }); await x.run(3);
  assert.equal(x.s.blocks[0].state, 'CLAIMED');
});

test('pay the phone never asked for goes back after the 12-hour window', async () => {
  fresh(); const x = setup({ blocks: 1 }); x.accept(); await x.setAside(); x.clockIn(); clock(1); await x.run();
  clock(H); await x.run(); assert.equal(x.s.blocks[0].state, 'DUE'); clock(12 * H + 1000); await x.run(3);
  assert.equal(x.s.blocks[0].lapsed, true); assert.equal(x.s.blocks[0].state, 'RETURNED');
});

test('the desk refuses to pay a block once too little time is left on the firm hold', async () => {
  fresh(); const x = setup({ blocks: 1 }); x.accept(); await x.setAside(); x.clockIn(); clock(1); await x.run();
  clock(H); x.s.blocks[0].holdExpiresAt = Date.now() + 30 * H; x.phoneInvoices(); await x.run();
  assert.equal(x.s.blocks[0].state, 'REVIEW'); assert.equal(sim.calls.filter(c => c === 'D.send_payment').length, 0);
});

test('if the firm cannot pay the holds, the shift is not funded and nothing is taken', async () => {
  fresh(); sim.firmFails = true; const x = setup(); x.accept(); await x.setAside(); await x.run();
  assert.equal(x.s.state, 'NOT_FUNDED');
});

test('a hash already held for a different amount (reused from another shift) is never counted as set aside', async () => {
  fresh(); const x = setup(); x.accept(); const h = x.s.blocks[0].hash; sim.invoices.set(h, { status: 'Received', invoice_address: 'hold:' + h, invoice: { amount: '0x1' } });
  await x.setAside(); await x.run();
  assert.equal(x.s.state, 'NOT_FUNDED'); assert.equal(sim.calls.filter(c => c === 'D.send_payment').length, 0); assert.equal(sim.invoices.get(h).status, 'Received');
});

test('a settle lost in a desk crash is sent again, so the firm pay is still collected', async () => {
  fresh(); sim.loseSettle = 1; const x = setup({ blocks: 1 }); x.accept(); await x.setAside();
  x.clockIn(); clock(1); await x.run(); x.phoneInvoices(); clock(H); await x.run(5);
  assert.equal(x.s.blocks[0].state, 'PAID_WORKER', 'the first settle was lost');
  clock(31000); await x.run(5); assert.equal(x.s.blocks[0].state, 'CLAIMED');
});

test('the firm says nobody is at the door: the trip pay goes back, nothing is paid, the shift closes as disputed', async () => {
  fresh(); const x = setup({ startsIn: 1000 }); x.accept(); await x.setAside(); x.arrived(); x.s.state = 'DISPUTED'; await x.run(5);
  assert.equal(x.states(), 'RETURNED,RETURNED,RETURNED'); assert.ok(x.s.closed); assert.equal(sim.calls.filter(c => c === 'D.send_payment').length, 0);
});

test('a phone that cannot be reached for an hour is retried, not given up on, and is paid once it is back', async () => {
  fresh(); const x = setup({ blocks: 1 }); x.accept(); await x.setAside(); x.clockIn(); clock(1); await x.run(); x.phoneInvoices(); sim.unreachable = true;
  clock(H); for (let k = 0; k < 120; k++) { await x.run(1); clock(30000); }
  assert.equal(x.s.blocks[0].state, 'PAYING', 'still trying after an hour unreachable');
  sim.unreachable = false; clock(61000); await x.run(5); assert.equal(x.s.blocks[0].state, 'CLAIMED');
});

test('quick test: a worker has 5 minutes after lock-in to type the door code, not one part', async () => {
  fresh(); const x = setup({ blockMs: 60000, startsIn: 0 }); x.s.demoBlockSeconds = 60; x.accept(); await x.setAside();
  clock(2 * 60000); await x.run(); assert.equal(x.s.state, 'SET_ASIDE', 'still waiting after 2 minutes');
  clock(4 * 60000); await x.run(); assert.equal(x.s.state, 'NO_SHOW', 'a no-show after 6 minutes');
});

test('rolling lock: only trip pay and block 1 are locked at first; block 2 is locked while block 1 runs', async () => {
  fresh(); const x = setup({ rolling: true }); x.accept(); await x.setAside();
  assert.equal(x.states(), 'SET_ASIDE,PROPOSED,SET_ASIDE');
  x.clockIn(); clock(1); await x.run(3); assert.equal(x.s.blocks[1].state, 'SET_ASIDE');
});

test('a crash between steps cannot pay twice: running the engine again repeats nothing', async () => {
  fresh(); const x = setup({ blocks: 1 }); x.accept(); await x.setAside(); x.clockIn(); clock(1); await x.run(); x.phoneInvoices(); clock(H); await x.run(10);
  assert.equal(sim.calls.filter(c => c === 'D.send_payment').length, 1); assert.equal(sim.calls.filter(c => c === 'D.settle_invoice').length, 1);
});
