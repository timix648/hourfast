// The only code that moves money. Every step asks the nodes what is true, so it can stop and restart anywhere.
import { rpc, invoice, payment, units, ms, lspKey, UDT } from './nodes.mjs';
const H = 3600000, HOLD_LIFE = 63 * H, MIN_LEFT = 36 * H + 21 * 60000; // see docs/BUILD.md, "Numbers that must not drift"
export const items = s => [...s.blocks, s.trip]; // trip pay is its own hold: paid only on a late cancel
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
    if (['PROPOSED', 'ACCEPTED'].includes(s.state) && now - Date.parse(s.createdAt) > 30 * 60000) { s.state = 'CANCELLED_EARLY'; this.say(s, 'expired', 'Nobody set the pay aside within 30 minutes, so the shift was closed.'); }
    if (s.state === 'SET_ASIDE' && now > Math.max(Date.parse(s.startsAt), s.setAsideAt) + len) { s.state = 'NO_SHOW'; this.say(s, 'no_show', 'Nobody clocked in. Everything goes back to the firm.'); }
    if (s.state === 'IN_PROGRESS') for (const b of s.blocks) {
      const start = s.clockedInAt + b.i * len;
      if (b.state === 'SET_ASIDE' && !b.lapsed && now >= start && !(s.endedEarlyAt && s.endedEarlyAt < start)) this.set(s, b, 'STARTED', `Block ${b.i + 1} started.`);
      if (b.state === 'STARTED' && now >= start + len) this.set(s, b, 'DUE', `Block ${b.i + 1} finished.`);
    }
    // Pay the worker never asked for (no invoice from their phone) goes back once the promised window has passed: 12 hours, or 10 minutes on demo shifts.
    for (const b of items(s)) if (b.state === 'DUE' && !b.workerInvoice && b.dueAt && now - b.dueAt > (s.demoBlockSeconds ? 600000 : 12 * 3600000)) { b.lapsed = true; this.set(s, b, 'SET_ASIDE', b.trip ? 'Trip pay was not collected in time.' : `Block ${b.i + 1} pay was not collected in time.`); }
    if (s.state === 'CANCELLED_LATE' && s.trip.state === 'SET_ASIDE' && !s.trip.lapsed) this.set(s, s.trip, 'DUE', 'Trip pay is owed.');
  }
  goesBack(s, b) { if (b.lapsed) return b.state === 'SET_ASIDE';
    if (b.trip) return b.state === 'SET_ASIDE' && !['SET_ASIDE', 'CANCELLED_LATE'].includes(s.state);
    return b.state === 'SET_ASIDE' && (['NO_SHOW', 'CANCELLED_EARLY', 'CANCELLED_LATE', 'NOT_FUNDED'].includes(s.state) || (s.endedEarlyAt && s.endedEarlyAt < s.clockedInAt + b.i * s.blockMs)); }
  async money(s) {
    if (s.state === 'SETTING_ASIDE') return this.setAside(s);
    if (['NOT_FUNDED', 'CANCELLED_EARLY'].includes(s.state)) for (const b of items(s).filter(b => b.state === 'PROPOSED' && b.lockedAt)) await this.giveBack(s, b);
    for (const b of items(s).filter(b => this.goesBack(s, b))) await this.giveBack(s, b);
    for (const b of items(s).filter(b => b.state === 'PAID_WORKER')) await this.collect(s, b);
    const paying = items(s).find(b => b.state === 'PAYING');
    if (paying) return this.watch(s, paying);
    const due = items(s).find(b => b.state === 'DUE'); if (due?.workerInvoice) await this.payWorker(s, due);
  }
  async setAside(s) {
    let held = 0;
    for (const b of items(s)) {
      const amount = b.payCents + b.feeCents;
      let i = await invoice('D', b.hash);
      if (!i) { b.lockedAt = Date.now(); this.store.save(s); i = await rpc('D', 'new_invoice', { amount: units(amount), currency: 'Fibt', payment_hash: b.hash, hash_algorithm: 'sha256', udt_type_script: UDT, final_expiry_delta: ms(59), expiry: '0xe10', description: 'Hourfast shift pay' }); }
      if (i.status === 'Received') { held++; continue; }
      const p = await payment('E', b.hash);
      if (!p) await rpc('E', 'send_payment', { invoice: i.invoice_address, tlc_expiry_limit: ms(64) });
      else if (p.status === 'Failed') return this.notFunded(s);
    }
    if (s.state !== 'SETTING_ASIDE') return; // cancelled while we waited for the nodes
    if (held === items(s).length) { s.state = 'SET_ASIDE'; s.setAsideAt = Date.now(); items(s).forEach(b => b.state = 'SET_ASIDE'); this.say(s, 'set_aside', 'Pay set aside.'); }
    else if (Date.now() - s.askedAt > 90000) this.notFunded(s);
  }
  notFunded(s) { if (s.state !== 'SETTING_ASIDE') return; s.state = 'NOT_FUNDED'; this.say(s, 'not_funded', 'The pay could not be set aside. Nothing was taken.'); }
  async giveBack(s, b) {
    const i = await invoice('D', b.hash);
    if (i && i.status !== 'Cancelled') { if (i.status === 'Paid') return this.set(s, b, 'REVIEW', 'We are checking this payment.'); await rpc('D', 'cancel_invoice', { payment_hash: b.hash }); }
    const p = await payment('E', b.hash); if (p && p.status !== 'Failed') return; // the firm has its money only when its own node says so
    this.set(s, b, 'RETURNED', `Block ${b.i + 1} went back to the firm.`);
  }
  async payWorker(s, b) {
    const hold = await invoice('D', b.hash); if (hold?.status !== 'Received') return this.set(s, b, 'REVIEW', 'We are checking this payment.');
    if (b.lockedAt + HOLD_LIFE - Date.now() < MIN_LEFT) return this.set(s, b, 'REVIEW', 'Too late to pay this block safely.');
    this.set(s, b, 'PAYING', `Block ${b.i + 1} pay sent. It waits for the phone.`); // saved before the money moves
    await this.watch(s, b);
  }
  async watch(s, b) {
    const p = await payment('D', b.hash);
    if (!p) return void await rpc('D', 'send_payment', { invoice: b.workerInvoice, trampoline_hops: [await lspKey()], tlc_expiry_limit: ms(31 + 40 / 60), max_fee_amount: units(Math.max(1, Math.floor(b.feeCents / 2))) }); // one payment per hash, so a repeat cannot pay twice
    if (p.status === 'Success') { this.set(s, b, 'PAID_WORKER', `Block ${b.i + 1} paid to the worker.`); await this.collect(s, b); }
    else if (p.status === 'Failed') { // nothing reached the worker, so trying again cannot pay twice
      b.why = p.failed_error; b.tries = (b.tries || 0) + 1; const hold = await invoice('D', b.hash);
      if (/InvoiceCancelled|Expired/i.test(p.failed_error || '') || b.tries > 30 || hold?.status !== 'Received' || b.lockedAt + HOLD_LIFE - Date.now() < MIN_LEFT) return this.set(s, b, 'REVIEW', 'We are checking this payment.');
      if (Date.now() < (b.retryAt || 0)) return; b.retryAt = Date.now() + Math.min(5000 * b.tries, 60000); this.store.save(s);
      await rpc('D', 'send_payment', { invoice: b.workerInvoice, trampoline_hops: [await lspKey()], tlc_expiry_limit: ms(31 + 40 / 60), max_fee_amount: units(Math.max(1, Math.floor(b.feeCents / 2))) }); }
  }
  async collect(s, b) {
    const i = await invoice('D', b.hash); if (i.status === 'Paid') return this.set(s, b, 'CLAIMED', `Block ${b.i + 1} collected from the firm.`);
    if (i.status !== 'Received') throw Error('cannot collect ' + i.status);
    if (b.collecting) return; const p = await payment('D', b.hash); b.preimage = p.payment_preimage; // the phone revealed this when it took the pay
    await rpc('D', 'settle_invoice', { payment_hash: b.hash, payment_preimage: p.payment_preimage }); b.collecting = true;
  }
  settleState(s) {
    if (s.state === 'IN_PROGRESS' && items(s).every(b => ['CLAIMED', 'RETURNED', 'REVIEW'].includes(b.state))) { s.state = 'DONE'; this.say(s, 'shift_done', 'Shift finished.'); }
    s.closed = ['DONE', 'NO_SHOW', 'CANCELLED_EARLY', 'CANCELLED_LATE', 'NOT_FUNDED'].includes(s.state) && items(s).every(b => ['CLAIMED', 'RETURNED', 'REVIEW'].includes(b.state) || (b.state === 'PROPOSED' && !b.lockedAt));
    if (s.closed && !s.closedAt) s.closedAt = new Date().toISOString();
    this.store.save(s);
  }
}
