// Hourfast backend. Same routes and shapes as mock/server.mjs. node api.mjs (http://127.0.0.1:4601)
import http from 'node:http'; import { execFileSync } from 'node:child_process'; import { randomBytes, createHash, timingSafeEqual } from 'node:crypto'; import { DatabaseSync } from 'node:sqlite';
import { Engine, items } from './engine.mjs'; import { Onboard, config as walletConfig } from './onboard.mjs'; import { Record, counts, workerEntry, freeze } from './record.mjs'; import { receipt, publicKey, attest } from './receipts.mjs'; import { freeHubSlots } from './hubslots.mjs'; import { lendTestPhone, testPhonesFree, startTestPhones } from './testphone.mjs'; import { chain } from './record.mjs'; import { rpc, units, UDT, invoice, payment } from './nodes.mjs'; import { readFileSync as readSecret } from 'node:fs';
const PORT = process.env.PORT || 4601, DB = process.env.HOURFAST_DB || '/var/lib/hourfast/hourfast.db';
const db = new DatabaseSync(DB); db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS shifts(id TEXT PRIMARY KEY, closed INT, body TEXT); CREATE TABLE IF NOT EXISTS backups(id TEXT PRIMARY KEY, box TEXT, at INT)');
const q = { get: db.prepare('SELECT body FROM shifts WHERE id=?'), put: db.prepare('INSERT INTO shifts VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET closed=excluded.closed, body=excluded.body'), act: db.prepare('SELECT id FROM shifts WHERE closed=0'), all: db.prepare('SELECT body FROM shifts ORDER BY rowid DESC LIMIT 200'), everything: db.prepare('SELECT body FROM shifts'), byHash: db.prepare('SELECT body FROM shifts WHERE body LIKE ? LIMIT 1') };
const live = new Map(); // one object per shift, so the API and the engine never overwrite each other
const store = { get(id) { if (!live.has(id)) { const r = q.get.get(id); if (!r) return null; live.set(id, JSON.parse(r.body)); } return live.get(id); }, save(s) { q.put.run(s.id, s.closed ? 1 : 0, JSON.stringify(s)); live.set(s.id, s); }, active: () => q.act.all().map(r => r.id) };
const clients = new Set(), sha = x => createHash('sha256').update(x).digest('hex');
const say = (s, kind, text, extra = {}) => { const e = { seq: s.events.length + 1, shiftId: s.id, kind, text, at: new Date().toISOString(), ...extra }; s.events.push(e); store.save(s); for (const c of clients) if (!c.shift || c.shift === s.id) c.res.write(`id: ${e.seq}\nevent: update\ndata: ${JSON.stringify(e)}\n\n`); };
const engine = new Engine(store, say);
// Freeze the record line of every shift that closed before lines were frozen. Their states have not changed since, so this matches what is on CKB.
for (const r of q.everything.all()) { const x = JSON.parse(r.body); if (x.closedAt && (!x.rec || !x.wrec)) { freeze(x); q.put.run(x.id, x.closed ? 1 : 0, JSON.stringify(x)); } }
class Bad extends Error { constructor(code, error, message) { super(message); this.code = code; this.error = error; } }
const pub = b => ({ i: b.i, payCents: b.payCents, hash: b.hash, state: b.state, hasInvoice: !!b.workerInvoice });
const view = s => { const sum = f => s.blocks.filter(f).reduce((a, b) => a + b.payCents, 0);
  return { id: s.id, firm: s.firm, lockMode: s.lockMode || 'all', title: s.title, place: s.place, startsAt: s.startsAt, blockMinutes: s.blockMinutes, cutoffMinutes: s.cutoffMinutes, details: s.details || '', hasContact: !!s.contact, autoLock: !!s.autoLock, lockOpensAt: new Date(Date.parse(s.startsAt) - 6 * 3600000).toISOString(), payPerBlockCents: s.payPerBlockCents, feeCents: s.feeCents, worker: s.worker, state: s.state, demoBlockSeconds: s.demoBlockSeconds,
    openBy: s.firstDueAt ? new Date(s.firstDueAt + 12 * 3600000).toISOString() : null, lockCents: items(s).reduce((a, b) => a + b.payCents + b.feeCents, 0), trip: pub(s.trip), blocks: s.blocks.map(pub), events: s.events, createdAt: s.createdAt,
    payer: s.payer || 'demo', testPhone: !!s.testPhone, payTheseInvoices: s.payer === 'own' && s.state === 'SETTING_ASIDE' ? items(s).filter(b => b.holdInvoice && b.state === 'PROPOSED').map(b => ({ item: b.trip ? 'trip' : 'block ' + (b.i + 1), cents: b.payCents + b.feeCents, invoice: b.holdInvoice, paid: !!b.heldAt })) : [], payBy: s.payer === 'own' && s.state === 'SETTING_ASIDE' ? new Date(s.askedAt + 30 * 60000).toISOString() : null, arrivedAt: s.arrivedAt ? new Date(s.arrivedAt).toISOString() : null, notLetIn: !!s.notLetIn, lateUnfunded: !!s.lateUnfunded,
    totals: { setAsideCents: sum(b => ['SET_ASIDE', 'STARTED', 'DUE', 'PAYING'].includes(b.state)), paidCents: sum(b => ['PAID_WORKER', 'CLAIMED'].includes(b.state)) + (['PAID_WORKER', 'CLAIMED'].includes(s.trip.state) ? s.trip.payCents : 0), returnedCents: sum(b => b.state === 'RETURNED') + (s.trip.state === 'RETURNED' ? s.trip.payCents : 0) } }; };
const get = i => store.get(i) ?? (() => { throw new Bad(404, 'not_found', 'That shift does not exist.'); })();
const need = (s, ...st) => { if (!st.includes(s.state)) throw new Bad(409, 'wrong_state', `Not possible while the shift is ${s.state}.`); };
const who = (s, role, key) => { const want = s[role + 'Key'], got = Buffer.from(sha(key || '')); if (!want || !timingSafeEqual(Buffer.from(want), got)) throw new Bad(403, 'not_yours', `Only the ${role} can do that.`); };
const text = (v, n) => String(v ?? '').trim().slice(0, n), int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const onboard = new Onboard(db, Bad), TYPE_ID = '0x00000000000000000000000000000000000000000000000000545950455f4944';
const record = new Record(() => q.everything.all().map(r => JSON.parse(r.body)));
if (process.env.PUBLISH_RECORD === '1') setInterval(() => record.tick(), 15000); // only the live service writes the firm record; test copies never do
let lastBreak = 0, lastWhat = null; // loaded from the database below, so a restart does not reopen the window // judges may stop our own services on purpose, at most once a minute
// Judges may stop our own services on purpose, but only from a live demo shift they posted (its firm key), at most
// 3 times per shift and 6 times an hour per address, once a minute overall, and never while another tester's pay is moving.
function breakIt(what, shiftId, key, ip) {
  if (!['desk', 'backend'].includes(what)) throw new Bad(400, 'bad_input', 'You can stop the desk or the backend.');
  const s = get(String(shiftId || '')); who(s, 'firm', key);
  if (!s.demoBlockSeconds || s.closed || Date.now() - Date.parse(s.createdAt) > 2 * 3600000) throw new Bad(409, 'not_now', 'Stopping a service works only during a demo shift you posted in the last 2 hours.');
  if (ip !== 'local' && hits('breakip', ip, 36e5) >= 6) throw new Bad(429, 'limit', 'You have stopped our services a lot this hour. Please wait a while.');
  if (hits('breakshift', s.id, 864e5) >= 3) throw new Bad(429, 'limit', 'This shift has already stopped our services 3 times. Start another shift to try again.');
  const moving = store.active().filter(id => id !== s.id).map(id => store.get(id)).some(x => x.state === 'SETTING_ASIDE' || items(x).some(b => ['PAYING', 'PAID_WORKER'].includes(b.state)));
  if (moving) throw new Bad(409, 'busy', "Another tester's pay is moving right now. Try again in a minute.");
  lastBreak = Math.max(lastBreak, lastStop()?.at ?? 0); if (Date.now() - lastBreak < 60000) throw new Bad(429, 'wait', 'Something was just stopped. Try again in a minute.'); lastBreak = Date.now(); lastWhat = what; hit('break', what); hit('breakshift', s.id); if (ip !== 'local') hit('breakip', ip);
  if (what === 'backend') { setTimeout(() => process.kill(process.pid, 'SIGKILL'), 300); return { ok: true, stopped: 'backend', note: 'The backend stops now and restarts in about 3 seconds.' }; }
  const pid = execFileSync('pgrep', ['-u', 'hourfast', '-f', '-x', '/opt/hourfast/bin/fnn -c /var/lib/hourfast/D/config.yml -d /var/lib/hourfast/D'], { encoding: 'utf8' }).trim().split('\n')[0];
  process.kill(Number(pid), 'SIGKILL'); return { ok: true, stopped: 'desk', note: 'The desk node was killed. It restarts in about 5 seconds.' };
}
// An income statement for an accountant: every payment the worker received, by month, signed by us. The JSON can be checked
// against our published key; the CSV is the same lines for a spreadsheet. Each line carries the secret the worker's phone revealed.
function statement(w, csv) {
  const pays = q.everything.all().map(r => JSON.parse(r.body)).filter(s => s.worker?.lock === w).flatMap(s => [...s.blocks, s.trip].filter(b => b?.state === 'CLAIMED' && b.preimage)
    .map(b => ({ date: (s.events.find(e => e.kind === (b.trip ? 'trip_paid_worker' : 'block_paid_worker') && (b.trip || e.block === b.i))?.at) ?? s.closedAt, shift: s.id, firm: s.firm.id, firmName: s.firm.name,
      what: b.trip ? 'Trip pay (late cancel)' : `Block ${b.i + 1} of ${s.blocks.length}`, cents: b.payCents, paymentHash: b.hash, secret: b.preimage })))
    .sort((a, b) => a.date.localeCompare(b.date));
  const months = {}; for (const p of pays) { const m = p.date.slice(0, 7); months[m] = (months[m] || 0) + p.cents; }
  const st = attest({ kind: 'income-statement', worker: w, network: 'ckb-testnet', currency: 'SUSD (test dollars)', generatedAt: new Date().toISOString(), totalCents: pays.reduce((a, p) => a + p.cents, 0),
    months: JSON.stringify(months), payments: JSON.stringify(pays) });
  if (!csv) return { ...st, months, payments: pays, receiptKey: publicKey, howToCheck: 'Ed25519 over the canonical JSON of every field except signature, with months and payments as the JSON strings; key in docs/receipt-key.json. sha256(secret) equals paymentHash for each payment.' };
  // A cell starting with = + - @ would run as a formula in a spreadsheet: prefix it with ' so it stays text (negative numbers are ours, not typed text).
  const esc = v => { let t = String(v); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(t)) t = "'" + t; return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  const lines = [['date', 'shift', 'firm', 'what', 'amount_usd', 'payment_hash', 'secret'].join(','), ...pays.map(p => [p.date, p.shift, p.firmName || p.firm, p.what, (p.cents / 100).toFixed(2), p.paymentHash, p.secret].map(esc).join(','))];
  lines.push('', `total,,,,${(st.totalCents / 100).toFixed(2)}`, `# Test money on CKB testnet. Signed version: /api/workers/${w}/statement (signature ${st.signature})`);
  return { __raw: { type: 'text/csv; charset=utf-8', body: lines.join('\n') + '\n', filename: `hourfast-income-${w.slice(0, 10)}.csv` } };
}
// A worker's history from closed shifts they accepted with their wallet's lock. Same hash chain as the firm record.
function workerRecord(w) {
  const mine = q.everything.all().map(r => JSON.parse(r.body)).filter(s => s.worker?.lock === w && s.closedAt).sort((a, b) => a.closedAt.localeCompare(b.closedAt) || a.id.localeCompare(b.id));
  const entries = mine.map(workerEntry);
  const counts = { shifts: entries.length, worked: entries.filter(e => e.blocksPaid > 0).length, noShows: entries.filter(e => e.state === 'NO_SHOW').length, cancelledLateOnThem: entries.filter(e => e.state === 'CANCELLED_LATE').length, paidCents: entries.reduce((a, e) => a + e.paidCents, 0) };
  return { worker: w, entries, counts, statement: attest({ worker: w, head: chain(entries), ...counts, at: new Date().toISOString() }), receiptKey: publicKey };
}
const median = a => { a = a.filter(x => x >= 0).sort((x, y) => x - y); return a.length ? a[a.length >> 1] : null; };
function summary() {
  const all = q.all.all().map(r => JSON.parse(r.body)), at = (s, k, i) => { const e = s.events.find(e => e.kind === k && (i === undefined || e.block === i)); return e ? Date.parse(e.at) : null; };
  const blocks = all.flatMap(s => [...s.blocks, s.trip].filter(Boolean).map(b => ({ s, b }))), paid = blocks.filter(x => ['PAID_WORKER', 'CLAIMED'].includes(x.b.state));
  const gap = (x, y) => (x && y && x >= y ? x - y : null), wait = paid.map(({ s, b }) => b.trip ? gap(at(s, 'trip_paid_worker'), at(s, 'trip_paying')) : gap(at(s, 'block_paid_worker', b.i), at(s, 'block_paying', b.i))).filter(x => x !== null);
  const aside = all.map(s => gap(at(s, 'set_aside'), at(s, 'setting_aside'))).filter(x => x !== null);
  return { shifts: all.length, byState: all.reduce((o, s) => (o[s.state] = (o[s.state] || 0) + 1, o), {}), blocksPaid: paid.length, paidCents: paid.reduce((a, x) => a + x.b.payCents, 0),
    returned: blocks.filter(x => x.b.state === 'RETURNED').length, review: blocks.filter(x => x.b.state === 'REVIEW').length,
    shiftBlocksPaid: paid.filter(x => !x.b.trip).length, tripsPaid: paid.filter(x => x.b.trip).length,
    lateCancels: (l => ({ total: l.length, tripPaid: l.filter(s => s.trip.state === 'CLAIMED').length, notCollectedByWorker: l.filter(s => s.trip.lapsed && s.trip.state === 'RETURNED').length,
      beforePayWasSetAside: l.filter(s => s.lateUnfunded).length, review: l.filter(s => s.trip.state === 'REVIEW').length, stillOpen: l.filter(s => !s.closedAt).length }))(all.filter(s => s.state === 'CANCELLED_LATE')),
    secondsToSetAsideMedian: median(aside) === null ? null : median(aside) / 1000, secondsPayWaitedMedian: median(wait) === null ? null : median(wait) / 1000, secondsPayWaitedLongest: wait.length ? Math.max(...wait) / 1000 : null, since: all.at(-1)?.createdAt ?? null }; }
// Abuse limits for the public demo: anyone can post shifts, and every set-aside locks some of the demo firm's test money.
// Limits are kept in the database, so stopping the backend (which judges may do on purpose) does not reset them.
db.exec('CREATE TABLE IF NOT EXISTS hits(kind TEXT, who TEXT, at INT); CREATE INDEX IF NOT EXISTS hits_k ON hits(kind, who, at)');
const hitCount = db.prepare('SELECT count(*) n FROM hits WHERE kind = ? AND who = ? AND at > ?'), hitAdd = db.prepare('INSERT INTO hits VALUES(?, ?, ?)'), hitPrune = db.prepare('DELETE FROM hits WHERE at < ?');
const hits = (kind, who, ms) => hitCount.get(kind, who, Date.now() - ms).n, hit = (kind, who) => hitAdd.run(kind, who, Date.now());
// Plain per-address limits for public routes that cost us work: accepting a shift and asking for a cash-out invoice.
// Short cache for the heavy public reads, so a loop of requests cannot slow the payment engine on the same thread.
const cache = new Map(), cached = (k, ms, f) => { const c = cache.get(k); if (c && Date.now() - c.at < ms) return c.v; const v = f(); cache.set(k, { at: Date.now(), v }); return v; };
const limit = (kind, ip, perHour, msg) => { if (ip === 'local' || TEAM.includes(ip)) return; if (hits(kind, ip, 36e5) >= perHour) throw new Bad(429, 'slow_down', msg); hit(kind, ip); };
setInterval(() => hitPrune.run(Date.now() - 2 * 864e5), 36e5).unref();
const lastStop = () => db.prepare("SELECT who, at FROM hits WHERE kind = 'break' ORDER BY at DESC LIMIT 1").get();
{ const l = lastStop(); if (l) { lastBreak = l.at; lastWhat = l.who; } }
const LOCK_CAP = Number(process.env.FIRM_LOCK_CAP || 8000), PER_HOUR = 10, PER_DAY = 40;
const TEAM = (process.env.TEAM_IPS || '').split(',').filter(Boolean); // our own testers: no posting limit
function limitPosts(ip) { if (ip === 'local' || TEAM.includes(ip)) return;
  if (hits('post', ip, 36e5) >= PER_HOUR || hits('post', ip, 864e5) >= PER_DAY) throw new Bad(429, 'limit', 'You have posted a lot of test shifts. Please wait a while.'); hit('post', ip); }
const lockedCents = () => store.active().map(id => store.get(id)).filter(s => ['SETTING_ASIDE', 'SET_ASIDE', 'IN_PROGRESS', 'CANCELLED_LATE'].includes(s.state))
  .reduce((a, s) => a + items(s).filter(b => !['CLAIMED', 'RETURNED', 'PROPOSED'].includes(b.state) || s.state === 'SETTING_ASIDE').reduce((x, b) => x + b.payCents + b.feeCents, 0), 0);
// Lost-phone backups: a sealed box under a name derived from the worker's recovery code. We cannot open or link it.
const putBackup = db.prepare('INSERT INTO backups(id, box, at) VALUES(?, ?, ?) ON CONFLICT(id) DO UPDATE SET box = excluded.box, at = excluded.at'), getBackup = db.prepare('SELECT box, at FROM backups WHERE id = ?'), countBackups = db.prepare('SELECT count(*) n FROM backups');
function limitSaves(ip) { if (ip === 'local') return; if (hits('backup', ip, 36e5) >= 120) throw new Bad(429, 'limit', 'Too many backups. Please wait a while.'); hit('backup', ip); }
// Settling a payment stuck in REVIEW. Only from this server (nginx always sets x-real-ip, so 'local' cannot come from outside)
// and only with the operator token. It acts only when the nodes' own records make the answer clear, and logs what it did.
async function resolveReview(id, n, action, ip, key) {
  const tok = readSecret('/var/lib/hourfast/secrets/operator.token', 'utf8').trim();
  if (ip !== 'local' || !key || key.length !== tok.length || !timingSafeEqual(Buffer.from(key), Buffer.from(tok))) throw new Bad(403, 'forbidden', 'Not allowed.');
  const s = get(id), b = items(s)[n]; if (!b || b.state !== 'REVIEW') throw new Bad(409, 'wrong_state', 'That item is not in review.');
  const hold = await invoice('D', b.hash), toWorker = await payment('D', b.hash), fromFirm = s.payer === 'own' ? null : await payment('E', b.hash);
  const facts = { hold: hold?.status ?? 'none', toWorker: toWorker?.status ?? 'none', fromFirm: s.payer === 'own' ? 'outside wallet' : fromFirm?.status ?? 'none' };
  const what = b.trip ? 'Trip pay' : `Block ${b.i + 1}`;
  if (toWorker?.status === 'Success') { // the worker was paid: collect from the firm if the hold is still there
    if (hold?.status !== 'Received' && hold?.status !== 'Paid') return { done: false, facts, why: 'The worker was paid but the firm hold is gone. Needs a person.' };
    s.closed = false; engine.set(s, b, 'PAID_WORKER', `${what}: checked by the operator, the worker was paid.`); engine.one(s.id); return { done: 'PAID_WORKER', facts };
  }
  if (toWorker?.status === 'Inflight') return { done: false, facts, why: 'A payment to the worker is still in flight. Wait.' };
  if (action === 'return') { // give the money back to the firm; the worker was not paid
    if (hold && !['Cancelled', 'Paid'].includes(hold.status)) await rpc('D', 'cancel_invoice', { payment_hash: b.hash });
    if (hold?.status === 'Paid') return { done: false, facts, why: 'The hold was already settled.' };
    engine.set(s, b, 'RETURNED', `${what}: checked by the operator and sent back to the firm. The worker was not paid.`); return { done: 'RETURNED', facts };
  }
  if (action === 'retry') { // pay the worker again on a fresh invoice from their phone
    if (hold?.status !== 'Received') return { done: false, facts, why: 'The firm hold is not there any more, so there is nothing to pay from.' };
    b.workerInvoice = undefined; b.tries = 0; b.why = undefined; s.closed = false; engine.set(s, b, 'DUE', `${what}: checked by the operator, paying again when the phone is back.`); return { done: 'DUE', facts };
  }
  return { done: false, facts, why: 'Choose return or retry.' };
}
const rosterShifts = r => q.everything.all().map(x => JSON.parse(x.body)).filter(s => s.roster === r).map(s => store.get(s.id)).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
function rosterView(r) { const shifts = rosterShifts(r); if (!shifts.length) throw new Bad(404, 'not_found', 'No such roster.');
  const count = f => shifts.filter(f).length, paid = shifts.reduce((a, s) => a + items(s).filter(b => b.state === 'CLAIMED').reduce((x, b) => x + b.payCents, 0), 0);
  return { roster: r, title: shifts[0].title, startsAt: shifts[0].startsAt, slots: shifts.length, accepted: count(s => s.worker), setAside: count(s => s.setAsideAt), working: count(s => s.state === 'IN_PROGRESS'), done: count(s => s.state === 'DONE'), cancelledLate: count(s => s.state === 'CANCELLED_LATE'), paidCents: paid,
    shifts: shifts.map(s => ({ id: s.id, state: s.state, worker: s.worker?.name ?? null, testPhone: !!s.testPhone, paidCents: items(s).filter(b => b.state === 'CLAIMED').reduce((x, b) => x + b.payCents, 0) })) }; }
// One shift. A roster calls this once per worker slot with the same firm key.
function postShift(b, given = {}) {
    const starts = b.startsAt ? Date.parse(b.startsAt) : Date.now(), mins = b.blockMinutes ?? 90, cut = Math.min(360, Math.max(0, Number(b.cutoffMinutes ?? 120) || 0)), demo = b.demoBlockSeconds ?? null, lockMode = b.lockMode === 'rolling' ? 'rolling' : 'all', trip = b.tripPayCents ?? Math.max(100, Math.round(b.payPerBlockCents / 200) * 100);
    if (!text(b.title, 80) || !int(b.blocks, 1, 8) || !int(b.payPerBlockCents, 100, 10000)) throw new Bad(400, 'bad_input', 'Need a title, 1 to 8 blocks, and pay per block from $1 to $100.');
    if (demo !== null && starts - Date.now() > 2 * 3600000) throw new Bad(400, 'bad_input', 'A demo shift must start within 2 hours.');
    // A test wallet can receive $30 (its channel's room), and the demo firm's total lock is shared by everyone: keep one shift within that.
    if (b.blocks * b.payPerBlockCents + trip > 3000) throw new Bad(400, 'too_big', 'On the test network a worker\'s wallet holds up to $30, so keep the wages plus trip pay at $30 or less. For example 4 blocks of $6 and $3 trip pay.');
    if (!int(trip, 100, b.payPerBlockCents)) throw new Bad(400, 'bad_input', 'Trip pay must be from $1 up to the pay for one block.');
    if (!Number.isFinite(starts) || !int(mins, 15, 480) || mins * b.blocks > 480 || !int(cut, 0, 1440) || (demo !== null && !int(demo, 5, 600))) throw new Bad(400, 'bad_input', 'Check the start time, block length (a shift is at most 8 hours) and cut-off.');
    const key = given.key ?? randomBytes(24).toString('base64url'), fee = Math.ceil(b.payPerBlockCents * 0.03);
    const s = { id: 'sh_' + randomBytes(4).toString('hex'), firm: { id: 'firm_demo', name: text(b.firmName, 60) || 'Demo Catering' }, title: text(b.title, 80), place: text(b.place, 80), details: text(b.details, 600), contact: text(b.contact, 120), startsAt: new Date(starts).toISOString(), blockMinutes: mins, cutoffMinutes: cut, demoBlockSeconds: demo, blockMs: demo ? demo * 1000 : mins * 60000, lockMode, payPerBlockCents: b.payPerBlockCents, feeCents: fee * b.blocks, worker: null, state: 'PROPOSED', doorCode: String(1000 + randomBytes(2).readUInt16BE() % 9000), doorTries: 0, firmKey: sha(key), blocks: Array.from({ length: b.blocks }, (_, i) => ({ i, payCents: b.payPerBlockCents, feeCents: fee, hash: null, state: 'PROPOSED' })), trip: { i: b.blocks, trip: true, payCents: trip, feeCents: Math.ceil(trip * 0.03), hash: null, state: 'PROPOSED' }, events: [], createdAt: new Date().toISOString(), ...(b.autoLock ? { autoLock: true } : {}) };
    if (given.roster) s.roster = given.roster;
    say(s, 'shift_posted', 'Shift posted.'); return { shift: view(s), doorCode: s.doorCode, firmKey: key, inviteUrl: '/s/' + s.id }; }
const routes = [
  ['POST', /^\/api\/admin\/review\/(\w+)\/(\d)$/, ([i, n], b, k, ip) => resolveReview(i, +n, b.action, ip, k)],
  ['POST', /^\/api\/wallet\/backup$/, (_, b, _k, ip) => { limitSaves(ip); if (!/^[0-9a-f]{64}$/.test(b.id || '') || typeof b.box !== 'string' || b.box.length > 16000 || !/^[A-Za-z0-9+/=]+\.[A-Za-z0-9+/=]+$/.test(b.box)) throw new Bad(400, 'bad_input', 'Not a backup.');
    if (!getBackup.get(b.id) && countBackups.get().n >= 20000) throw new Bad(503, 'full', 'Backups are full right now. Your code still rebuilds your pay secrets.');
    putBackup.run(b.id, b.box, Date.now()); return { saved: true }; }],
  ['GET', /^\/api\/wallet\/backup\/([0-9a-f]{64})$/, ([id], _b, _k, ip) => { limitSaves(ip); const r = getBackup.get(id); if (!r) throw new Bad(404, 'not_found', 'No backup for that code.'); return { box: r.box, savedAt: new Date(r.at).toISOString() }; }],
  ['GET', /^\/api\/wallet\/config$/, () => walletConfig],
  ['POST', /^\/api\/wallet\/register$/, (_, b) => onboard.register(b)],
  ['POST', /^\/api\/wallet\/sponsor$/, (_, b, _k, ip) => onboard.sponsor(b, ip)],
  ['POST', /^\/api\/shifts$/, (_, b, _k, ip) => { limitPosts(ip); return postShift(b); }],
  // Rosters: an agency books a team for one event. One post makes one shift per worker slot, all with the same firm key.
  ['POST', /^\/api\/rosters$/, (_, b, _k, ip) => { limitPosts(ip); if (!int(b.slots, 2, 20)) throw new Bad(400, 'bad_input', 'A roster has 2 to 20 workers.');
    const id = 'ro_' + randomBytes(4).toString('hex'), first = postShift(b, { roster: id }), rest = Array.from({ length: b.slots - 1 }, () => postShift(b, { roster: id, key: first.firmKey }));
    return { roster: id, firmKey: first.firmKey, slots: [first, ...rest].map(x => ({ shiftId: x.shift.id, inviteUrl: x.inviteUrl, doorCode: x.doorCode })) }; }],
  ['GET', /^\/api\/rosters\/(ro_[0-9a-f]{8})$/, ([r]) => rosterView(r)],
  ['POST', /^\/api\/rosters\/(ro_[0-9a-f]{8})\/(set-aside|cancel)$/, async ([r, what], _b, k) => { const shifts = rosterShifts(r); if (!shifts.length) throw new Bad(404, 'not_found', 'No such roster.'); who(shifts[0], 'firm', k);
    const out = []; for (const s of shifts) { if (what === 'set-aside' && s.state !== 'ACCEPTED') continue; if (what === 'cancel' && !['PROPOSED', 'ACCEPTED', 'SETTING_ASIDE', 'SET_ASIDE'].includes(s.state)) continue;
      const res = await fetch(`http://127.0.0.1:${PORT}/api/shifts/${s.id}/${what}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + k }, body: '{}' }); out.push({ shiftId: s.id, ok: res.ok, message: res.ok ? undefined : (await res.json()).message }); }
    return { ...rosterView(r), done: out }; }],
  // The firm's contact is private: only the worker who accepted (or the firm) gets it. Shift pages and /proof are public.
  // "I'm at the door" is only the worker's word. Until the trip pay is owed, the firm can answer "nobody is here": the trip pay then goes
  // back to the firm and the shift is closed as DISPUTED, in the public log of both sides. No one has to judge it, and a firm that
  // disputes often, or a worker who is disputed often, shows it to everyone. If the firm says nothing, the worker is paid as before.
  ['POST', /^\/api\/shifts\/(\w+)\/dispute-arrival$/, ([i], _b, k) => { const s = get(i); who(s, 'firm', k);
    if (s.state !== 'SET_ASIDE' || !s.arrivedAt) throw new Bad(409, 'wrong_state', 'Only while a worker says they are at the door and the shift has not started.');
    s.state = 'DISPUTED'; s.disputedAt = Date.now(); say(s, 'arrival_disputed', 'The firm says nobody was at the door. The trip pay goes back to the firm, and the shift is marked as disputed on both records.'); engine.one(s.id); return { shift: view(s) }; }],
  ['GET', /^\/api\/shifts\/(\w+)\/contact$/, ([i], _b, k) => { const s = get(i); try { who(s, 'worker', k); } catch { try { who(s, 'firm', k); } catch { throw new Bad(403, 'not_yours', 'Only the worker who accepted can see the contact.'); } } return { contact: s.contact || '' }; }],
  ['GET', /^\/api\/shifts\/(\w+)$/, ([i]) => ({ shift: view(get(i)) })],
  ['GET', /^\/api\/hashes\/(0x[0-9a-f]{64})$/, ([h]) => { const r = q.byHash.get('%' + h + '%'); if (!r) throw new Bad(404, 'not_found', 'Unknown payment.'); return { shift: view(JSON.parse(r.body)) }; }],
  ['POST', /^\/api\/shifts\/(\w+)\/accept$/, ([i], b, _k, ip) => { const s = get(i); need(s, 'PROPOSED'); limit('accept', ip, 30, 'Too many shifts accepted from here this hour. Try again later.');
    if (!text(b.workerName, 40) || !Array.isArray(b.hashes) || b.hashes.length !== items(s).length || !b.hashes.every(h => /^0x[0-9a-f]{64}$/.test(h)) || new Set(b.hashes).size !== b.hashes.length) throw new Bad(400, 'bad_input', 'Need a name, one different hash per block, and one more for trip pay.');
    // Every hash must be new: a hash used by another shift would point at that shift's hold, so the desk could pay out money this firm never locked in.
    if (b.hashes.some(h => q.byHash.get('%' + h + '%'))) throw new Bad(409, 'hash_used', 'These payment codes were already used for another shift. Open the shift again to make new ones.');
    const key = randomBytes(24).toString('base64url'); s.worker = { name: text(b.workerName, 40), ...(/^0x[0-9a-f]{40}$/.test(b.workerLock || '') ? { lock: b.workerLock } : {}) }; s.workerKey = sha(key); items(s).forEach((x, k) => x.hash = b.hashes[k]); s.state = 'ACCEPTED'; say(s, 'shift_accepted', `${s.worker.name} accepted.`); return { shift: view(s), workerKey: key }; }],
  ['POST', /^\/api\/shifts\/(\w+)\/set-aside$/, ([i], body, k) => { const s = get(i); who(s, 'firm', k); need(s, 'ACCEPTED'); return { shift: view(setAside(s, body.payWith === 'own')) }; }],
  // The firm can ask us to lock in the pay by itself the moment the 6-hour window opens, so a busy firm cannot forget.
  ['POST', /^\/api\/shifts\/(\w+)\/auto-lock$/, ([i], b, k) => { const s = get(i); who(s, 'firm', k); if (!['PROPOSED', 'ACCEPTED'].includes(s.state)) throw new Bad(409, 'wrong_state', 'The pay is already locked in or the shift is closed.');
    s.autoLock = !!b.on; say(s, 'auto_lock', s.autoLock ? 'The pay will be locked in by itself when the 6-hour window opens.' : 'Automatic set-aside turned off.'); return { shift: view(s) }; }],
];
function setAside(s, own) {
    // payWith 'own': the firm pays the desk's hold invoices from any Fiber wallet it runs, not from our demo firm node.
    if (own && s.lockMode === 'rolling') throw new Bad(400, 'bad_input', 'Paying from your own wallet needs the whole shift locked in at once.');
    if (own && !s.demoBlockSeconds && Date.parse(s.startsAt) - Date.now() > 6 * 3600000) throw new Bad(409, 'too_early', 'When you pay from your own wallet, lock in the pay within 6 hours of the start.');
    // 6 h: the hold lasts 63 h and the desk pays only while 36 h 21 m remain. The phone can prepare only the running block's
    // payment, so a phone that goes off early needs the full 12 h promise on the last block: 6 + 8 + 12 + 36 h 21 m = 62 h 21 m.
    // At 12 h the real window for the last block was only 6 h 39 m.
    if (!s.demoBlockSeconds && Date.parse(s.startsAt) - Date.now() > 6 * 3600000) throw new Bad(409, 'too_early', 'Lock in the pay within 6 hours of the start.');
    const lockWant = (s.lockMode === 'rolling' ? [s.trip, s.blocks[0]] : items(s)).reduce((a, b) => a + b.payCents + b.feeCents, 0); if (!own && lockedCents() + lockWant > LOCK_CAP) throw new Bad(429, 'busy', 'The demo firm has a lot of pay locked in right now. Please try again in a few minutes.');
    if (own) s.payer = 'own'; s.state = 'SETTING_ASIDE'; s.askedAt = Date.now(); say(s, 'setting_aside', own ? 'Waiting for the firm to pay the hold invoices from its own wallet.' : 'Locking in the pay.'); engine.one(s.id); return s; }
routes.push(
  ['POST', /^\/api\/shifts\/(\w+)\/blocks\/(\d)\/invoice$/, async ([i, n], b, k) => { const s = get(i), x = items(s)[n]; who(s, 'worker', k); if (!x) throw new Bad(404, 'not_found', 'No such block.');
    if (x.workerInvoice === b.invoice) return { shift: view(s) }; if (!['SET_ASIDE', 'STARTED', 'DUE'].includes(x.state)) throw new Bad(409, 'wrong_state', 'This block does not need an invoice now.');
    const { invoice: v } = await rpc('D', 'parse_invoice', { invoice: text(b.invoice, 4000) }).catch(() => { throw new Bad(400, 'bad_invoice', 'That is not a valid invoice.'); }), at = t => v.data.attrs.map(o => o[t]).find(y => y !== undefined);
    if (v.data.payment_hash !== x.hash || BigInt(v.amount ?? 0) !== BigInt(units(x.payCents)) || v.currency !== 'Fibt' || !at('udt_script')?.includes(UDT.args.slice(2))) throw new Bad(400, 'bad_invoice', 'That invoice does not match this block.');
    x.workerInvoice = b.invoice; say(s, 'invoice_ready', x.trip ? 'Trip pay is ready on the phone.' : `Block ${x.i + 1} pay is ready on the phone.`, x.trip ? {} : { block: x.i }); engine.one(s.id); return { shift: view(s) }; }], // the event lets screens say "you can put your phone away" at once
  ['POST', /^\/api\/shifts\/(\w+)\/arrived$/, ([i], _, k) => { const s = get(i); who(s, 'worker', k); need(s, 'SET_ASIDE');
    if (!s.demoBlockSeconds && Date.parse(s.startsAt) - Date.now() > 3600000) throw new Bad(409, 'too_early', 'You can say you have arrived from an hour before the start.');
    if (!s.arrivedAt) { s.arrivedAt = Date.now(); say(s, 'arrived', 'The worker says they are at the door.'); } return { shift: view(s) }; }],
  ['POST', /^\/api\/shifts\/(\w+)\/clock-in$/, ([i], b, k) => { const s = get(i); who(s, 'worker', k); need(s, 'SET_ASIDE'); if (s.doorTries >= 10) throw new Bad(429, 'locked', 'Too many wrong codes. Ask the firm.');
    if (String(b.doorCode) !== s.doorCode) { s.doorTries++; store.save(s); throw new Bad(403, 'wrong_code', 'That door code is not right.'); }
    s.state = 'IN_PROGRESS'; s.clockedInAt = Date.now(); s.firstDueAt = s.clockedInAt + s.blockMs; say(s, 'clocked_in', 'Worker clocked in.'); engine.one(s.id); return { shift: view(s) }; }],
  ['POST', /^\/api\/shifts\/(\w+)\/cancel$/, ([i], _, k) => { const s = get(i); who(s, 'firm', k); need(s, 'PROPOSED', 'ACCEPTED', 'SETTING_ASIDE', 'SET_ASIDE');
    const late = Date.parse(s.startsAt) - Date.now() < s.cutoffMinutes * 60000, funded = s.state === 'SET_ASIDE'; s.state = late ? 'CANCELLED_LATE' : 'CANCELLED_EARLY'; if (late) s.firstDueAt = Date.now();
    if (late && !funded) { s.lateUnfunded = true; say(s, 'cancelled', 'Firm cancelled late, before the pay was locked in. Nothing was locked, so nothing is owed, but it counts on the firm\'s record.', { late }); engine.one(s.id); return { shift: view(s) }; }
    say(s, 'cancelled', late ? 'Firm cancelled late.' : 'Firm cancelled in time.', { late }); engine.one(s.id); return { shift: view(s) }; }],
  ['POST', /^\/api\/shifts\/(\w+)\/end-early$/, ([i], _, k) => { const s = get(i); who(s, 'firm', k); need(s, 'IN_PROGRESS'); s.endedEarlyAt ??= Date.now(); say(s, 'ended_early', 'Firm ended the shift early. The current block is still paid.'); engine.one(s.id); return { shift: view(s) }; }],
  ['GET', /^\/api\/firms\/(\w+)\/record$/, ([f]) => { const entries = record.log(f), st = record.state, on = st.data?.firm === f; return { firmId: f, ...counts(entries), disputedArrivals: entries.filter(e => e.state === 'DISPUTED').length, entries, cellTxHash: on ? st.txHash : null, cell: on ? { type: { code_hash: TYPE_ID, hash_type: 'type', args: st.typeArgs }, publishedAt: st.at, shiftsOnChain: st.data.shifts } : null }; }],
  ['GET', /^\/api\/proof\/summary$/, () => cached('summary', 5000, summary)],
  ['GET', /^\/api\/receipts\/key$/, () => ({ alg: 'Ed25519', x: publicKey })],
  ['GET', /^\/api\/shifts\/(\w+)\/receipt$/, ([i]) => receipt(get(i))],
  ['GET', /^\/api\/workers\/(0x[0-9a-f]{40})\/record$/, ([w]) => workerRecord(w)],
  ['GET', /^\/api\/workers\/(0x[0-9a-f]{40})\/statement(\.csv)?$/, ([w, csv]) => statement(w, csv)],
  ['GET', /^\/api\/evidence$/, () => cached('evidence', 15000, () => ({ app: 'hourfast', exportedAt: new Date().toISOString(), receiptKey: { alg: 'Ed25519', x: publicKey }, summary: summary(), firmRecord: { ...record.state, typeId: TYPE_ID }, receipts: q.everything.all().map(r => JSON.parse(r.body)).filter(s => s.closedAt).map(receipt) }))],
  ['POST', /^\/api\/wallet\/cashout$/, async (_, b, _k, ip) => { limit('cashout', ip, 20, 'Too many cash-outs from here this hour. Try again later.'); if (!int(b.cents, 100, 10000)) throw new Bad(400, 'bad_input', 'Cash out $1 to $100.'); // test money goes back to our LSP, standing in for a bank transfer
    const { invoice_address } = await rpc('T', 'new_invoice', { amount: units(b.cents), currency: 'Fibt', payment_preimage: '0x' + randomBytes(32).toString('hex'), hash_algorithm: 'sha256', udt_type_script: UDT, expiry: '0x258', description: 'Hourfast test cash out' }); return { invoice: invoice_address }; }],
  ['POST', /^\/api\/demo\/break$/, (_, b, k, ip) => breakIt(b.what, b.shiftId, k, ip)],
  // A judge with no second phone can borrow one of our test phones for a fresh demo shift. Real Fiber wallet, run by us.
  ['POST', /^\/api\/shifts\/(\w+)\/test-phone$/, async ([i], _b, k, ip) => { const s = get(i); who(s, 'firm', k); need(s, 'PROPOSED');
    if (!s.demoBlockSeconds || Date.now() - Date.parse(s.createdAt) > 2 * 3600000) throw new Bad(409, 'not_now', 'Our test phone works only for a demo shift you just posted.');
    if (ip !== 'local' && hits('testphone', ip, 36e5) >= 6) throw new Bad(429, 'limit', 'You have borrowed our test phone a lot this hour. Please use your own phone, or wait a while.');
    const got = await lendTestPhone(s, `http://127.0.0.1:${PORT}`); if (!got) throw new Bad(503, 'busy', 'Both test phones are busy. Use your own phone, or try again in a few minutes.');
    if (ip !== 'local') hit('testphone', ip);
    const x = get(i); x.testPhone = true; say(x, 'test_phone', 'Our test phone accepted the shift. It is a real Fiber wallet run by Hourfast, so its keys are ours.');
    return { shift: view(x), workerKey: got.workerKey, doorCode: x.doorCode }; }],
  ['GET', /^\/api\/demo\/status$/, () => ({ lastBreak: lastBreak ? { what: lastWhat, at: new Date(lastBreak).toISOString() } : null, testPhonesFree: testPhonesFree() })],
  ['GET', /^\/api\/proof$/, () => cached('proof', 5000, () => ({ shifts: q.all.all().map(r => view(JSON.parse(r.body))).filter(s => s.state !== 'PROPOSED').map(s => ({ shiftId: s.id, state: s.state, blocks: s.blocks, trip: s.trip, events: s.events.map(({ text: _, ...e }) => e) })) }))],
);
const server = http.createServer(async (rq, r) => {
  const u = new URL(rq.url, 'http://x'); r.setHeader('Access-Control-Allow-Origin', process.env.WEB_ORIGIN || '*'); r.setHeader('Access-Control-Allow-Headers', 'content-type,authorization'); r.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  if (rq.method === 'OPTIONS') return r.writeHead(204).end();
  if (u.pathname === '/api/events') { if (clients.size >= 300) { r.writeHead(503, { 'content-type': 'application/json' }); return r.end('{"error":"busy","message":"Too many live screens open. The page still updates every few seconds."}'); } r.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' }); r.write(': ok\n\n'); const c = { res: r, shift: u.searchParams.get('shift') }; clients.add(c); rq.on('close', () => clients.delete(c)); return; }
  const send = (c, o) => { r.writeHead(c, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)); };
  try { let raw = ''; for await (const d of rq) { raw += d; if (raw.length > 2e4) throw new Bad(413, 'too_big', 'Too much data.'); }
    let body = {}; if (raw) try { body = JSON.parse(raw) ?? {}; } catch { throw new Bad(400, 'bad_json', 'That is not valid JSON.'); }
    const key = /^Bearer (\S+)$/.exec(rq.headers.authorization || '')?.[1];
    for (const [m, re, f] of routes) { const x = u.pathname.match(re); if (x && m === rq.method) { const out = await f(x.slice(1), body, key, rq.headers['x-real-ip'] || 'local'); if (out?.__raw) { r.writeHead(200, { 'content-type': out.__raw.type, 'content-disposition': `attachment; filename="${out.__raw.filename}"` }); return r.end(out.__raw.body); } return send(200, out); } }
    throw new Bad(404, 'not_found', 'No such route.');
  } catch (e) { if (!e.error) console.error(e.message); send(e.error ? e.code : 500, { error: e.error || 'server', message: e.error ? e.message : 'Something went wrong. Please try again.' }); }
});
server.keepAliveTimeout = 75000; server.headersTimeout = 80000; // longer than the web server in front of us
server.listen(PORT, '127.0.0.1', () => { console.log('Hourfast API on', PORT); if (!process.env.NO_ENGINE) startTestPhones(`http://127.0.0.1:${PORT}`); });
if (!process.env.NO_ENGINE) setInterval(() => { for (const id of store.active()) { const s = store.get(id); // automatic set-aside once the window opens
  if (s.autoLock && s.state === 'ACCEPTED' && (s.demoBlockSeconds || Date.parse(s.startsAt) - Date.now() <= 6 * 3600000)) try { setAside(s, false); } catch (e) { if (s.autoErr !== e.message) { s.autoErr = e.message; store.save(s); } } } }, 5000).unref();
if (!process.env.NO_ENGINE) setInterval(() => engine.tick(), 1000);
// The hub force-closes a channel whose peer stays disconnected (it closed the desk's on 16 Dec). Keep the desk connected to the hub
// and to the firm node: reconnect within a minute if the link drops.
if (!process.env.NO_ENGINE) { const P2P = { T: '/ip4/127.0.0.1/tcp/18328', E: '/ip4/127.0.0.1/tcp/18330' }, keys = {};
  setInterval(async () => { try { const peers = (await rpc('D', 'list_peers', {})).peers.map(p => p.pubkey);
    for (const n of ['T', 'E']) { keys[n] ??= (await rpc(n, 'node_info', {})).pubkey; if (!peers.includes(keys[n])) { console.log('desk reconnecting to', n); await rpc('D', 'connect_peer', { pubkey: keys[n], address: P2P[n] }); } } } catch (e) { console.error('desk link', e.message); } }, 60000).unref(); }
if (!process.env.NO_ENGINE) setInterval(() => freeHubSlots().then(r => { if (r.freed) console.log('hub slots freed', r.freed, 'of', r.active); }).catch(e => console.error('hub slots', e.message)), 5 * 60000).unref(); // see hubslots.mjs // NO_ENGINE=1 for a copy of the live database: never two engines on the same nodes
if (process.env.ACCEPT_WALLETS) { let on = false; setInterval(async () => { if (on) return; on = true; await onboard.accept().catch(e => console.error('accept', e.message)); on = false; }, 1500); }
