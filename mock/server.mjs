// Hourfast mock backend. No dependencies. Run: node mock/server.mjs  (http://localhost:4600)
// Same routes and shapes as the real backend. No real money, no Fiber. Every answer carries "mock": true.
import http from 'node:http';
import { randomBytes } from 'node:crypto';
const PORT = process.env.PORT || 4600, TICK = Number(process.env.BLOCK_SECONDS || 60) * 1000;
const shifts = new Map(), clients = new Set(), id = p => p + '_' + randomBytes(4).toString('hex');
const now = () => new Date().toISOString();
class Bad extends Error { constructor(code, error, message) { super(message); this.code = code; this.error = error; } }
const log = (s, kind, text, extra = {}) => {
  const e = { seq: s.events.length + 1, shiftId: s.id, kind, text, at: now(), ...extra };
  s.events.push(e);
  for (const c of clients) if (!c.shift || c.shift === s.id) c.res.write(`id: ${e.seq}\nevent: update\ndata: ${JSON.stringify(e)}\n\n`);
};
const view = s => {
  const sum = f => s.blocks.filter(f).reduce((a, b) => a + b.payCents, 0);
  const { doorCode, timers, ...pub } = s; const clean = h => { const { readying, ...o } = h; return o; }; pub.blocks = s.blocks.map(clean); pub.trip = clean(s.trip); const trip = ['PAID_WORKER', 'CLAIMED'].includes(s.trip.state) ? s.trip.payCents : 0;
  return { ...pub, mock: true, arrivedAt: s.arrivedAt ?? null, notLetIn: !!s.notLetIn, lateUnfunded: !!s.lateUnfunded, payer: s.payer || 'demo', payTheseInvoices: s.payer === 'own' && s.state === 'SETTING_ASIDE' ? [...s.blocks, s.trip].map(b => ({ item: b.trip ? 'trip' : 'block ' + (b.i + 1), cents: b.payCents + Math.ceil(b.payCents * 0.03), invoice: 'fibt_mock_' + (b.trip ? 'trip' : b.i), paid: false })) : [], payBy: s.payer === 'own' && s.state === 'SETTING_ASIDE' ? new Date(Date.now() + 30 * 60000).toISOString() : null, totals: {
    setAsideCents: sum(b => ['SET_ASIDE', 'STARTED', 'DUE', 'PAYING'].includes(b.state)),
    paidCents: sum(b => ['PAID_WORKER', 'CLAIMED'].includes(b.state)) + trip, returnedCents: sum(b => b.state === 'RETURNED') } };
};
const get = i => { const s = shifts.get(i); if (!s) throw new Bad(404, 'not_found', 'That shift does not exist.'); return s; };
const need = (s, ...st) => { if (!st.includes(s.state)) throw new Bad(409, 'wrong_state', `Not possible while the shift is ${s.state}.`); };
const T = s => s.demoBlockSeconds ? s.demoBlockSeconds * 1000 : TICK;
// The simulated phone makes a payment ready about 1.5 s after it is wanted, while it is on, like the real wallet. Screens wait for hasInvoice.
const ready = (s, b) => { if (!b || b.hasInvoice || !s.phoneOnline || b.readying) return; b.readying = true; setTimeout(() => { b.readying = false; if (b.hasInvoice || !s.phoneOnline || ['RETURNED', 'CLAIMED', 'PAID_WORKER'].includes(b.state)) return; b.hasInvoice = true; log(s, 'invoice_ready', (b.trip ? 'Trip pay' : `Block ${b.i + 1} pay`) + ' is ready on the phone.', b.trip ? {} : { block: b.i }); }, 1500); };
const finish = s => { if (s.state === 'IN_PROGRESS' && s.blocks.every(b => ['CLAIMED', 'RETURNED'].includes(b.state))) { s.state = 'DONE'; log(s, 'shift_done', 'Shift finished.'); } };
function pay(s, b) { // the worker's phone must be on for the money to land
  if (b.state !== 'DUE' && b.state !== 'PAYING') return;
  if (b.state === 'DUE') { b.state = 'PAYING'; log(s, b.trip ? 'trip_paying' : 'block_paying', (b.trip ? 'Trip pay' : `Block ${b.i + 1} pay`) + ' sent. Waiting for the phone.', b.trip ? {} : { block: b.i }); }
  if (!s.phoneOnline) return;
  setTimeout(() => { if (b.state !== 'PAYING') return; b.state = 'PAID_WORKER'; log(s, b.trip ? 'trip_paid' : 'block_paid', (b.trip ? 'Trip pay' : `Block ${b.i + 1}`) + ' paid to the worker.', b.trip ? {} : { block: b.i });
    setTimeout(() => { b.state = 'CLAIMED'; log(s, b.trip ? 'trip_claimed' : 'block_claimed', (b.trip ? 'Trip pay' : `Block ${b.i + 1}`) + ' collected from the firm.', b.trip ? {} : { block: b.i }); finish(s); const n = s.blocks.find(x => x.state === 'DUE'); if (n) pay(s, n); ready(s, s.blocks.find(x => ['SET_ASIDE', 'STARTED', 'DUE'].includes(x.state))); }, 600); }, 1500);
}
function run(s, i) {
  const b = s.blocks[i]; if (!b || s.state !== 'IN_PROGRESS' || s.endedEarly) return;
  b.state = 'STARTED'; log(s, 'block_started', `Block ${i + 1} started.`, { block: i }); if (!s.blocks.some(x => x.i < i && !['CLAIMED', 'RETURNED'].includes(x.state))) ready(s, b);
  const nx = s.blocks[i + 1]; if (s.lockMode === 'rolling' && nx?.state === 'PROPOSED') setTimeout(() => { nx.state = 'SET_ASIDE'; log(s, 'block_set_aside', `Block ${i + 2} pay set aside.`, { block: i + 1 }); }, 1500);
  s.timers.push(setTimeout(() => { b.state = 'DUE'; log(s, 'block_due', `Block ${i + 1} finished.`, { block: i });
    if (!s.blocks.some(x => x.state === 'PAYING')) pay(s, b); run(s, i + 1); }, T(s)));
}
const routes = [
  ['POST', /^\/api\/shifts$/, (_, b) => {
    const n = Number(b.blocks), p = Number(b.payPerBlockCents), t = b.tripPayCents ?? Math.max(100, Math.round(p / 400) * 100);
    if (!b.title || !(n >= 1 && n <= 8) || !Number.isInteger(p) || p < 100 || p > 10000) throw new Bad(400, 'bad_input', 'Need a title, 1 to 8 blocks, and pay per block from $1 to $100.');
    if (!Number.isInteger(t) || t < 100 || t > p) throw new Bad(400, 'bad_input', 'Trip pay must be from $1 up to the pay for one block.');
    const s = { id: id('sh'), firm: { id: 'firm_demo', name: b.firmName || 'Demo Catering' }, title: b.title, place: b.place || '', startsAt: b.startsAt || now(),
      blockMinutes: Number(b.blockMinutes) || 90, cutoffMinutes: Number(b.cutoffMinutes) || 120, autoLock: !!b.autoLock, details: String(b.details || '').slice(0, 600), hasContact: !!b.contact, lockOpensAt: new Date(Date.parse(b.startsAt || new Date().toISOString()) - 6 * 3600000).toISOString(), payPerBlockCents: p, feeCents: n * Math.ceil(p * 0.03), lockMode: b.lockMode === 'rolling' ? 'rolling' : 'all', lockCents: n * (p + Math.ceil(p * 0.03)) + t + Math.ceil(t * 0.03), trip: { i: n, trip: true, payCents: t, hash: null, state: 'PROPOSED', hasInvoice: false }, demoBlockSeconds: b.demoBlockSeconds ?? null, openBy: null,
      worker: null, state: 'PROPOSED', phoneOnline: true, doorCode: String(1000 + Math.floor(Math.random() * 9000)),
      blocks: Array.from({ length: n }, (_, i) => ({ i, payCents: p, hash: null, state: 'PROPOSED', hasInvoice: false })), events: [], timers: [], createdAt: now() };
    shifts.set(s.id, s); log(s, 'shift_posted', 'Shift posted.'); return { shift: view(s), doorCode: s.doorCode, firmKey: randomBytes(24).toString('base64url'), inviteUrl: `/s/${s.id}` }; }],
  ['GET', /^\/api\/shifts\/(\w+)$/, ([i]) => ({ shift: view(get(i)) })],
  ['POST', /^\/api\/shifts\/(\w+)\/accept$/, ([i], b) => { const s = get(i); need(s, 'PROPOSED');
    if (!b.workerName || !Array.isArray(b.hashes) || b.hashes.length !== s.blocks.length + 1 || !b.hashes.every(h => /^0x[0-9a-f]{64}$/.test(h)) || new Set(b.hashes).size !== b.hashes.length) throw new Bad(400, 'bad_input', 'Need a name, one different hash per block, and one more for trip pay.');
    s.worker = { name: b.workerName }; [...s.blocks, s.trip].forEach((x, k) => x.hash = b.hashes[k]); s.state = 'ACCEPTED'; log(s, 'shift_accepted', `${b.workerName} accepted.`); return { shift: view(s), workerKey: randomBytes(24).toString('base64url') }; }],
  ['POST', /^\/api\/rosters$/, (_, b) => { if (!(b.slots >= 2 && b.slots <= 20)) throw new Bad(400, 'bad_input', 'A roster has 2 to 20 workers.'); const id = 'ro_' + randomBytes(4).toString('hex'), firmKey = randomBytes(24).toString('base64url');
    const slots = Array.from({ length: b.slots }, () => { const r = routes.find(x => x[0] === 'POST' && String(x[1]) === String(/^\/api\/shifts$/))[2]([], b); const s = get(r.shift.id); s.roster = id; return { shiftId: s.id, inviteUrl: '/s/' + s.id, doorCode: s.doorCode }; });
    return { roster: id, firmKey, slots }; }],
  ['GET', /^\/api\/rosters\/(ro_[0-9a-f]{8})$/, ([r]) => { const sh = [...shifts.values()].filter(s => s.roster === r); if (!sh.length) throw new Bad(404, 'not_found', 'No such roster.');
    return { roster: r, title: sh[0].title, startsAt: sh[0].startsAt, slots: sh.length, accepted: sh.filter(s => s.worker).length, setAside: sh.filter(s => ['SET_ASIDE', 'IN_PROGRESS', 'DONE'].includes(s.state)).length, working: sh.filter(s => s.state === 'IN_PROGRESS').length, done: sh.filter(s => s.state === 'DONE').length, cancelledLate: sh.filter(s => s.state === 'CANCELLED_LATE').length, paidCents: 0, shifts: sh.map(s => ({ id: s.id, state: s.state, worker: s.worker?.name ?? null, testPhone: !!s.testPhone, paidCents: 0 })), mock: true }; }],
  ['POST', /^\/api\/shifts\/(\w+)\/test-phone$/, ([i]) => { const s = get(i); need(s, 'PROPOSED'); // mock: our test phone accepts at once
    s.worker = { name: 'Test phone' }; [...s.blocks, s.trip].forEach((x, k) => x.hash = '0x' + randomBytes(32).toString('hex')); s.state = 'ACCEPTED'; s.testPhone = true; log(s, 'test_phone', 'Our test phone accepted the shift.');
    return { shift: view(s), workerKey: randomBytes(24).toString('base64url'), doorCode: s.doorCode }; }],
  ['POST', /^\/api\/shifts\/(\w+)\/dispute-arrival$/, ([i]) => { const s = get(i); if (s.state !== 'SET_ASIDE' || !s.arrivedAt) throw new Bad(409, 'wrong_state', 'Only while a worker says they are at the door.'); s.state = 'DISPUTED'; [...s.blocks, s.trip].forEach(b => b.state = 'RETURNED'); log(s, 'arrival_disputed', 'The firm says nobody was at the door. The trip pay goes back to the firm, and the shift is marked as disputed on both records.'); return { shift: view(s) }; }],
  ['POST', /^\/api\/shifts\/(\w+)\/auto-lock$/, ([i], b = {}) => { const s = get(i); s.autoLock = !!b.on; log(s, 'auto_lock', s.autoLock ? 'The pay will be set aside by itself when the 6-hour window opens.' : 'Automatic set-aside turned off.'); return { shift: view(s) }; }],
  ['POST', /^\/api\/shifts\/(\w+)\/set-aside$/, ([i], body = {}) => { const s = get(i); need(s, 'ACCEPTED'); s.state = 'SETTING_ASIDE'; s.payer = body.payWith === 'own' ? 'own' : 'demo'; log(s, 'setting_aside', s.payer === 'own' ? 'Waiting for the firm to pay the hold invoices from its own wallet.' : 'Setting the pay aside.');
    setTimeout(() => { (s.lockMode === 'rolling' ? [s.blocks[0], s.trip] : [...s.blocks, s.trip]).forEach(b => b.state = 'SET_ASIDE'); s.state = 'SET_ASIDE'; log(s, 'set_aside', s.lockMode === 'rolling' ? 'Trip pay and block 1 set aside. Each next block is set aside while the one before it runs.' : 'Pay set aside.');
      s.timers.push(setTimeout(() => { if (s.state !== 'SET_ASIDE') return; s.state = 'NO_SHOW'; [...s.blocks, s.trip].forEach(b => b.state = 'RETURNED'); log(s, 'no_show', 'Nobody clocked in. Everything went back to the firm.'); }, Math.max(0, Date.parse(s.startsAt) - Date.now()) + T(s))); ready(s, s.trip); }, s.payer === 'own' ? 8000 : 2500); return { shift: view(s) }; }], // mock: an own-wallet firm "pays" after 8 s
  ['POST', /^\/api\/shifts\/(\w+)\/blocks\/(\d)\/invoice$/, ([i, n]) => { const s = get(i), x = [...s.blocks, s.trip][n]; if (!x) throw new Bad(404, 'not_found', 'No such block.'); if (!x.hasInvoice) { x.hasInvoice = true; log(s, 'invoice_ready', (x.trip ? 'Trip pay' : `Block ${x.i + 1} pay`) + ' is ready on the phone.', x.trip ? {} : { block: x.i }); } return { shift: view(s) }; }],
  ['POST', /^\/api\/shifts\/(\w+)\/arrived$/, ([i]) => { const s = get(i); need(s, 'SET_ASIDE'); if (s.arrivedAt) return { shift: view(s) }; s.arrivedAt = now(); log(s, 'arrived', 'The worker says they are at the door.');
    s.timers.push(setTimeout(() => { if (s.state !== 'SET_ASIDE') return; s.state = 'CANCELLED_LATE'; s.notLetIn = true; log(s, 'not_let_in', 'The worker was at the door and the shift did not start. Trip pay is owed.');
      s.blocks.forEach(x => x.state = 'RETURNED'); s.trip.state = 'DUE'; pay(s, s.trip); }, Math.max(0, Date.parse(s.startsAt) - Date.now()) + (s.demoBlockSeconds ? 60000 : 15 * 60000))); return { shift: view(s) }; }],
  ['POST', /^\/api\/shifts\/(\w+)\/clock-in$/, ([i], b) => { const s = get(i); need(s, 'SET_ASIDE'); if (String(b.doorCode) !== s.doorCode) throw new Bad(403, 'wrong_code', 'That door code is not right.');
    s.state = 'IN_PROGRESS'; s.trip.state = 'RETURNED'; s.openBy = new Date(Date.now() + T(s) + 12 * 3600000).toISOString(); log(s, 'clocked_in', 'Worker clocked in.'); run(s, 0); return { shift: view(s) }; }],
  ['POST', /^\/api\/shifts\/(\w+)\/cancel$/, ([i], b) => { const s = get(i); need(s, 'PROPOSED', 'ACCEPTED', 'SET_ASIDE');
    const late = b.demoLate ?? (Date.parse(s.startsAt) - Date.now() < s.cutoffMinutes * 60000); if (late && s.state !== 'SET_ASIDE') { s.state = 'CANCELLED_LATE'; s.lateUnfunded = true; log(s, 'cancelled', 'Firm cancelled late, before the pay was set aside. Nothing was locked, so nothing is owed, but it counts on the firm\'s record.', { late }); return { shift: view(s) }; }
    s.state = late ? 'CANCELLED_LATE' : 'CANCELLED_EARLY'; log(s, 'cancelled', late ? 'Firm cancelled late.' : 'Firm cancelled in time.', { late });
    [...s.blocks, s.trip].forEach(x => { if (late && x.trip) x.state = 'DUE'; else if (x.state === 'SET_ASIDE') x.state = 'RETURNED'; }); if (late) pay(s, s.trip); return { shift: view(s) }; }],
  ['POST', /^\/api\/shifts\/(\w+)\/end-early$/, ([i]) => { const s = get(i); need(s, 'IN_PROGRESS'); s.endedEarly = true; log(s, 'ended_early', 'Firm ended the shift early. The current block is still paid.');
    s.blocks.forEach(b => { if (b.state === 'SET_ASIDE') b.state = 'RETURNED'; }); finish(s); return { shift: view(s) }; }],
  ['GET', /^\/api\/firms\/(\w+)\/record$/, ([f]) => { const a = [...shifts.values()].filter(s => s.firm.id === f); return { mock: true, firmId: f, shifts: a.length, setAside: a.filter(s => s.events.some(e => e.kind === 'set_aside')).length, cancelledLate: a.filter(s => s.state === 'CANCELLED_LATE').length, cellTxHash: null }; }],
  ['GET', /^\/api\/proof\/summary$/, () => ({ mock: true, shifts: shifts.size, byState: {}, blocksPaid: 0, paidCents: 0, returned: 0, review: 0, secondsToSetAsideMedian: 2.5, secondsPayWaitedMedian: 8, secondsPayWaitedLongest: 150, since: null })],
  ['GET', /^\/api\/demo\/status$/, () => ({ mock: true, lastBreak: null })],
  ['POST', /^\/api\/demo\/break$/, (_, b) => { if (!['desk', 'backend'].includes(b.what)) throw new Bad(400, 'bad_input', 'You can stop the desk or the backend.'); return { mock: true, ok: true, stopped: b.what, note: 'Mock: nothing was stopped.' }; }],
  ['GET', /^\/api\/proof$/, () => ({ mock: true, shifts: [...shifts.values()].map(s => ({ shiftId: s.id, state: s.state, blocks: s.blocks, events: s.events })) })],
  ['POST', /^\/api\/demo\/(\w+)\/phone$/, ([i], b) => { const s = get(i); s.phoneOnline = !!b.online; log(s, b.online ? 'phone_on' : 'phone_off', b.online ? 'Phone is back on.' : 'Phone is off.'); if (b.online) { [...s.blocks, s.trip].filter(x => x.state === 'PAYING').forEach(x => pay(s, x)); ready(s, ['SET_ASIDE', 'CANCELLED_LATE'].includes(s.state) ? s.trip : s.blocks.find(x => ['SET_ASIDE', 'STARTED', 'DUE'].includes(x.state))); } return { shift: view(s) }; }],
];
http.createServer(async (q, r) => {
  const u = new URL(q.url, 'http://x'); r.setHeader('Access-Control-Allow-Origin', '*'); r.setHeader('Access-Control-Allow-Headers', 'content-type,authorization'); r.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  if (q.method === 'OPTIONS') return r.writeHead(204).end();
  if (u.pathname === '/api/events') { r.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' }); r.write(': ok\n\n'); const c = { res: r, shift: u.searchParams.get('shift') }; clients.add(c); q.on('close', () => clients.delete(c)); return; }
  const send = (c, o) => { r.writeHead(c, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)); };
  try { let raw = ''; for await (const d of q) { raw += d; if (raw.length > 1e5) throw new Bad(413, 'too_big', 'Too much data.'); }
    let body = {}; if (raw) try { body = JSON.parse(raw); } catch { throw new Bad(400, 'bad_json', 'That is not valid JSON.'); }
    for (const [m, re, f] of routes) { const x = u.pathname.match(re); if (x && m === q.method) return send(200, f(x.slice(1), body)); }
    throw new Bad(404, 'not_found', 'No such route.');
  } catch (e) { send(e.code && e.error ? e.code : 500, { error: e.error || 'server', message: e.message }); }
}).listen(PORT, process.env.HOST || '127.0.0.1', () => console.log('Hourfast mock on', PORT));
