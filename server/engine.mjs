// The only code that moves money. Every step asks the nodes what is true, so it can stop and restart anywhere.
import { rpc, invoice, payment, units, ms, lspKey, UDT } from './nodes.mjs'; import { freeze } from './record.mjs';
const H = 3600000, HOLD_LIFE = 63 * H, MIN_LEFT = 36 * H + 21 * 60000; // see docs/BUILD.md, "Numbers that must not drift"
export const items = s => [...s.blocks, s.trip]; // trip pay is its own hold: paid only on a late cancel
// 'rolling': the firm locks trip pay and the first block, then each next block while the one before it runs. Less cash tied up.
// Time left on the firm's hold. The desk reads the real expiry of the held payment from its channel when it can; the 63 h
// figure is only the fallback for our own firm node, whose limit we set. An outside wallet sets its own limit, so its holds always use the real one.
const left = b => (b.holdExpiresAt ?? b.lockedAt + HOLD_LIFE) - Date.now();
async function tlcExpiry(hash) { for (const c of (await rpc('D', 'list_channels', {})).channels) for (const t of c.pending_tlcs || []) if (t.payment_hash === hash && t.status?.Inbound) return Number(t.expiry); return null; }
const firstLock = s => s.lockMode === 'rolling' ? [s.trip, s.blocks[0]] : items(s);
export class Engine {
  constructor(store, say) { this.store = store; this.say = say; this.busy = new Set(); }
  async tick() { await Promise.all(this.store.active().map(id => this.one(id))); }
  async one(id) {
    if (this.busy.has(id)) return; this.busy.add(id);
    try { const s = this.store.get(id); this.clock(s); await this.money(s); this.settleState(s); }
    catch (e) { const s = this.store.get(id), m = String(e.message).slice(0, 200); if (s.lastError !== m) { s.lastError = m; this.store.save(s); console.error(new Date().toISOString(), id, m); } }
    finally { this.busy.delete(id); }
  }
  set(s, b, state, text) { b.state = state; if (state === 'DUE') b.dueAt ??= Date.now(); this.say(s, (b.trip ? 'trip_' : 'block_') + state.toLowerCase(), b.trip ? text.replace(/^Block \d+( pay)?/, 'Trip pay') : text, b.trip ? {} : { block: b.i }); }
  clock(s) { // time and rules only, no money
    const now = Date.now(), len = s.blockMs;
    // A shift nobody funds closes at its start time (demo shifts after 30 minutes, to keep the public demo tidy).
    if (['PROPOSED', 'ACCEPTED'].includes(s.state) && (s.demoBlockSeconds ? now - Date.parse(s.createdAt) > 30 * 60000 : now > Date.parse(s.startsAt))) { s.state = 'CANCELLED_EARLY'; this.say(s, 'expired', 'The pay was never locked in, so the shift was closed.'); }
    // The worker said "I'm at the door" and the shift still has not started: the firm kept them out, so trip pay is owed.
    if (s.state === 'SET_ASIDE' && s.arrivedAt && now > Math.max(Date.parse(s.startsAt), s.arrivedAt) + (s.demoBlockSeconds ? 60000 : 15 * 60000)) { s.state = 'CANCELLED_LATE'; s.notLetIn = true; s.firstDueAt = now; this.say(s, 'not_let_in', 'The worker was at the door and the shift did not start. Trip pay is owed.'); }
    // Time to clock in before it counts as a no-show: one part on a real shift; at least 5 minutes on a quick test, so a worker who
    // has to get the door code from the firm is not marked absent after one minute (a hirer's test on 17 Dec).
    if (s.state === 'SET_ASIDE' && !s.arrivedAt && now > Math.max(Date.parse(s.startsAt), s.setAsideAt) + (s.demoBlockSeconds ? Math.max(len, 5 * 60000) : len)) { s.state = 'NO_SHOW'; this.say(s, 'no_show', 'Nobody clocked in. Everything goes back to the firm.'); }
    if (s.state === 'IN_PROGRESS') for (const b of s.blocks) {
      const start = s.clockedInAt + b.i * len;
      if (b.state === 'SET_ASIDE' && !b.lapsed && now >= start && !(s.endedEarlyAt && s.endedEarlyAt < start)) this.set(s, b, 'STARTED', `Block ${b.i + 1} started.`);
      if (s.lockMode === 'rolling' && b.state === 'STARTED' && s.blocks[b.i + 1]?.state === 'PROPOSED') s.blocks[b.i + 1].wantLock = true;
      if (s.lockMode === 'rolling' && b.state === 'PROPOSED' && b.i > 0 && now >= start && !b.uncovered && !(s.endedEarlyAt && s.endedEarlyAt < start)) { b.uncovered = true; s.endedEarlyAt = start;
        this.say(s, 'not_covered', `The firm did not lock in block ${b.i + 1} in time, so the shift ended after block ${b.i}. The worker can leave and is paid for every block worked.`); }
      if (b.state === 'STARTED' && now >= start + len) this.set(s, b, 'DUE', `Block ${b.i + 1} finished.`);
    }
    // Pay the worker never asked for (no invoice from their phone) goes back once the promised window has passed: 12 hours, or 30 minutes on demo shifts.
    for (const b of items(s)) if (b.state === 'DUE' && !b.workerInvoice && (b.dueAt ?? s.firstDueAt) && now - (b.dueAt ?? s.firstDueAt) > (s.demoBlockSeconds ? 1800000 : 12 * 3600000)) { b.lapsed = true; this.set(s, b, 'SET_ASIDE', b.trip ? 'Trip pay was not collected in time.' : `Block ${b.i + 1} pay was not collected in time.`); }
    if (s.state === 'CANCELLED_LATE' && s.trip.state === 'SET_ASIDE' && !s.trip.lapsed) this.set(s, s.trip, 'DUE', 'Trip pay is owed.');
  }
  goesBack(s, b) { if (b.lapsed) return b.state === 'SET_ASIDE';
    if (b.trip) return b.state === 'SET_ASIDE' && !['SET_ASIDE', 'CANCELLED_LATE'].includes(s.state);
    return b.state === 'SET_ASIDE' && (['NO_SHOW', 'DISPUTED', 'CANCELLED_EARLY', 'CANCELLED_LATE', 'NOT_FUNDED'].includes(s.state) || (s.endedEarlyAt && s.endedEarlyAt < s.clockedInAt + b.i * s.blockMs)); }
  async money(s) {
    if (s.state === 'SETTING_ASIDE') return this.setAside(s);
    const over = ['NOT_FUNDED', 'CANCELLED_EARLY', 'CANCELLED_LATE', 'NO_SHOW', 'DISPUTED', 'DONE'].includes(s.state) || s.lateUnfunded;
    for (const b of items(s).filter(b => b.state === 'PROPOSED' && (over || b.uncovered || (s.endedEarlyAt && s.endedEarlyAt < s.clockedInAt + b.i * s.blockMs)))) {
      if (b.lockedAt) await this.giveBack(s, b); else if (s.state !== 'SETTING_ASIDE' && s.lockMode === 'rolling' && !b.trip && (b.uncovered || s.endedEarlyAt || over) && ['IN_PROGRESS', 'DONE', 'CANCELLED_LATE', 'NO_SHOW', 'CANCELLED_EARLY'].includes(s.state) && s.setAsideAt) this.set(s, b, 'RETURNED', `Block ${b.i + 1} was never locked, so nothing moved.`); }
    if (s.state === 'IN_PROGRESS') for (const b of s.blocks.filter(b => b.wantLock && b.state === 'PROPOSED' && !b.uncovered)) {
      const r = await this.lockOne(b, s); if (r === 'held') this.set(s, b, 'SET_ASIDE', `Block ${b.i + 1} pay locked in.`); else if (r === 'failed') { b.uncovered = true; s.endedEarlyAt ??= s.clockedInAt + b.i * s.blockMs; this.say(s, 'not_covered', `The firm could not lock in block ${b.i + 1}, so the shift ends after block ${b.i}.`); } }
    for (const b of items(s).filter(b => this.goesBack(s, b))) await this.giveBack(s, b);
    for (const b of items(s).filter(b => b.state === 'PAID_WORKER')) await this.collect(s, b);
    const paying = items(s).find(b => b.state === 'PAYING');
    if (paying) return this.watch(s, paying);
    const due = items(s).find(b => b.state === 'DUE'); if (due?.workerInvoice) await this.payWorker(s, due);
  }
  async setAside(s) {
    let held = 0; const want = firstLock(s);
    for (const b of want) { const r = await this.lockOne(b, s); if (r === 'held') held++; else if (r === 'failed') return this.notFunded(s); }
    if (s.state !== 'SETTING_ASIDE') return; // cancelled while we waited for the nodes
    if (held === want.length) { s.state = 'SET_ASIDE'; s.setAsideAt = Date.now(); want.forEach(b => b.state = 'SET_ASIDE'); this.say(s, 'set_aside', s.lockMode === 'rolling' ? 'Trip pay and block 1 locked in. Each next block is locked in while the one before it runs.' : 'Pay locked in.'); }
    else if (Date.now() - s.askedAt > (s.payer === 'own' ? 30 * 60000 : 90000)) this.notFunded(s); // an outside wallet gets 30 minutes to pay
  }
  async lockOne(b, s) { // the firm's node, or the firm's own outside wallet, pays the desk a hold on the phone's hash. Safe to repeat.
    let i = await invoice('D', b.hash);
    if (!i) { b.lockedAt = Date.now(); i = await rpc('D', 'new_invoice', { amount: units(b.payCents + b.feeCents), currency: 'Fibt', payment_hash: b.hash, hash_algorithm: 'sha256', udt_type_script: UDT, final_expiry_delta: ms(59), expiry: '0xe10', description: 'Hourfast shift pay' }); }
    // A hold on this hash for a different amount was made for something else (a hash reused from another shift): never count it as ours.
    if (BigInt(i.invoice?.amount ?? 0) !== BigInt(units(b.payCents + b.feeCents))) { s && (s.why = 'This payment code was already used for a different amount.'); return 'failed'; }
    b.lockedAt ??= Date.now(); // after a crash the hold exists but its time was not saved: the earlier time is safer, so never move it later
    b.holdInvoice ??= i.invoice_address;
    if (i.status === 'Received') {
      b.heldAt ??= Date.now(); b.holdExpiresAt ??= await tlcExpiry(b.hash) ?? undefined;
      if (s?.payer === 'own') { // the outside wallet chose the hold's time limit: refuse it if it would end before we could still pay safely
        if (!b.holdExpiresAt) return 'pending';
        const end = Date.parse(s.startsAt) + (b.trip ? 0 : (b.i + 1) * s.blockMs);
        if (b.holdExpiresAt < end + (s.demoBlockSeconds ? 1800000 : 12 * H) + MIN_LEFT) { /* must cover the worker's 12 h window too */ await rpc('D', 'cancel_invoice', { payment_hash: b.hash }); s.why = 'Your wallet gave the payment too short a time limit, so it was sent back.'; return 'failed'; }
      }
      return 'held';
    }
    if (s?.payer === 'own') return 'pending'; // the firm pays from its own Fiber wallet
    const p = await payment('E', b.hash);
    if (!p) { await rpc('E', 'send_payment', { invoice: i.invoice_address, tlc_expiry_limit: ms(64) }); return 'pending'; }
    return p.status === 'Failed' ? 'failed' : 'pending';
  }
  notFunded(s) { if (s.state !== 'SETTING_ASIDE') return; s.state = 'NOT_FUNDED'; this.say(s, 'not_funded', s.why || 'The pay could not be locked in. Nothing was taken.'); }
  async giveBack(s, b) {
    const i = await invoice('D', b.hash);
    if (i && BigInt(i.invoice?.amount ?? 0) !== BigInt(units(b.payCents + b.feeCents))) { b.state = 'RETURNED'; return; } // someone else's hold on a reused hash: never touch it
    if (i && i.status !== 'Cancelled') { if (i.status === 'Paid') return this.set(s, b, 'REVIEW', 'We are checking this payment.'); await rpc('D', 'cancel_invoice', { payment_hash: b.hash }); }
    if (s.payer === 'own') { if ((await invoice('D', b.hash))?.status !== 'Cancelled' && i) return; } else { const p = await payment('E', b.hash); if (p && p.status !== 'Failed') return; } // the firm has its money only when its own node says so; an outside wallet gets it back when the desk cancels
    this.set(s, b, 'RETURNED', `Block ${b.i + 1} went back to the firm.`);
  }
  async payWorker(s, b) {
    const hold = await invoice('D', b.hash); if (hold?.status !== 'Received') return this.set(s, b, 'REVIEW', 'We are checking this payment.');
    if (left(b) < MIN_LEFT) return this.set(s, b, 'REVIEW', 'Too late to pay this block safely.');
    this.set(s, b, 'PAYING', `Block ${b.i + 1} pay sent. It waits for the phone.`); // saved before the money moves
    await this.watch(s, b);
  }
  async watch(s, b) {
    const p = await payment('D', b.hash);
    if (!p) return void await rpc('D', 'send_payment', { invoice: b.workerInvoice, trampoline_hops: [await lspKey()], tlc_expiry_limit: ms(31 + 40 / 60), max_fee_amount: units(Math.max(1, Math.floor(b.feeCents / 2))) }); // one payment per hash, so a repeat cannot pay twice
    if (p.status === 'Success') { this.set(s, b, 'PAID_WORKER', `Block ${b.i + 1} paid to the worker.`); await this.collect(s, b); }
    else if (p.status === 'Failed') { // nothing reached the worker, so trying again cannot pay twice
      // An unreachable phone (closed browser, no signal) fails the payment with a routing error: that is the phone being off, so keep
      // trying, at most once a minute, for as long as the firm's hold allows. Count only real retries, not every check of the engine.
      b.why = p.failed_error; const hold = await invoice('D', b.hash);
      if (/InvoiceCancelled|Expired/i.test(p.failed_error || '') || hold?.status !== 'Received' || left(b) < MIN_LEFT) return this.set(s, b, 'REVIEW', 'We are checking this payment.');
      if (Date.now() < (b.retryAt || 0)) return; b.tries = (b.tries || 0) + 1; b.retryAt = Date.now() + Math.min(5000 * b.tries, 60000); this.store.save(s);
      await rpc('D', 'send_payment', { invoice: b.workerInvoice, trampoline_hops: [await lspKey()], tlc_expiry_limit: ms(31 + 40 / 60), max_fee_amount: units(Math.max(1, Math.floor(b.feeCents / 2))) }); }
  }
  async collect(s, b) {
    const i = await invoice('D', b.hash); if (i.status === 'Paid') return this.set(s, b, 'CLAIMED', `Block ${b.i + 1} collected from the firm.`);
    if (i.status !== 'Received') throw Error('cannot collect ' + i.status);
    // Settle, then wait. If the hold is still only Received 30 s later (the desk died before the settle stuck), settle again: repeating it is safe.
    if (b.collectingAt && Date.now() - b.collectingAt < 30000) return; const p = await payment('D', b.hash); b.preimage = p.payment_preimage; // the phone revealed this when it took the pay
    await rpc('D', 'settle_invoice', { payment_hash: b.hash, payment_preimage: p.payment_preimage }); b.collectingAt = Date.now(); delete b.collecting;
  }
  settleState(s) {
    if (s.state === 'IN_PROGRESS' && items(s).every(b => ['CLAIMED', 'RETURNED', 'REVIEW'].includes(b.state))) { s.state = 'DONE'; this.say(s, 'shift_done', 'Shift finished.'); }
    s.closed = ['DONE', 'NO_SHOW', 'DISPUTED', 'CANCELLED_EARLY', 'CANCELLED_LATE', 'NOT_FUNDED'].includes(s.state) && items(s).every(b => ['CLAIMED', 'RETURNED', 'REVIEW'].includes(b.state) || (b.state === 'PROPOSED' && !b.lockedAt));
    if (s.closed && !s.closedAt) { s.closedAt = new Date().toISOString(); freeze(s); } // the record line is fixed from here on
    this.store.save(s);
  }
}
