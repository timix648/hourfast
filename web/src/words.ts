import { serverNow } from './clock';
// Words for each state, from the build document. They were chosen to be true: change them only together.
import type { Hold, HoldState, Shift } from './api';

export const money = (cents: number) => {
  const neg = cents < 0, c = Math.abs(Math.round(cents));
  const s = c % 100 === 0 ? '$' + (c / 100).toLocaleString('en-US') : '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return neg ? '-' + s : s;
};

export const shiftPayCents = (s: Shift) => s.blocks.reduce((a, b) => a + b.payCents, 0);
export const tripCents = (s: Shift) => s.trip?.payCents ?? 0;
/** The fee is 3% of each hold, rounded up per hold, as the backend works it out. */
export const feeFor = (cents: number) => Math.ceil(cents * 0.03);
export const lockFor = (blocks: number, payPerBlock: number, trip: number) => blocks * (payPerBlock + feeFor(payPerBlock)) + trip + feeFor(trip);
export const lockCents = (s: Shift) => s.lockCents ?? lockFor(s.blocks.length, s.payPerBlockCents, tripCents(s));
/** How long before the start the pay can be locked in. Demo shifts can be locked in at any time. */
export const SET_ASIDE_HOURS = 6;
export const workerName = (s: Shift) => s.worker?.name || 'The worker';

const PAID: HoldState[] = ['PAID_WORKER', 'CLAIMED'];
export const isPaid = (h: Hold) => PAID.includes(h.state);
export const paidCents = (s: Shift) => s.totals?.paidCents ?? s.blocks.filter(isPaid).reduce((a, b) => a + b.payCents, 0);
/** Everything that reached the worker, trip pay included. The server's total already counts the trip; without it, add it here. */
export const receivedCents = (s: Shift) => s.totals ? s.totals.paidCents
  : s.blocks.filter(isPaid).reduce((a, b) => a + b.payCents, 0) + (s.trip && ['PAID_WORKER', 'CLAIMED'].includes(s.trip.state) ? s.trip.payCents : 0);

/** The block that is running, or being paid, right now. */
export const currentBlock = (s: Shift) =>
  s.blocks.find(b => b.state === 'STARTED') ?? s.blocks.find(b => ['DUE', 'PAYING', 'REVIEW'].includes(b.state)) ?? null;

/** The firm's late-cancel cut-off in words, e.g. "2 hours" or "90 minutes". */
export const hours = (m: number) => m % 60 === 0 ? `${m / 60} hour${m === 60 ? '' : 's'}` : `${m} minutes`;
/** The moment after which a cancel counts as late. */
export const cutoffAt = (s: Shift) => new Date(Date.parse(s.startsAt) - s.cutoffMinutes * 60e3).toISOString();
/** What "late" means for this shift as a clock time, so the worker never has to do sums: "after 1:45 PM", or "now" once that time has passed. */
export const lateWords = (s: Shift) => (Date.parse(cutoffAt(s)) <= serverNow() ? 'now' : `after ${clock(cutoffAt(s))}`);

const partMs = (s: Shift) => (s.demoBlockSeconds ? s.demoBlockSeconds * 1000 : s.blockMinutes * 60000);
/** When part i of the shift runs: from clock-in once the worker has started, otherwise from the planned start. */
export function partTimes(s: Shift, i: number): { start: number; end: number } {
  const started = [...s.events].reverse().find(e => e.kind === 'block_started' && e.block === i);
  const inAt = s.events.find(e => e.kind === 'clocked_in');
  const start = started ? Date.parse(started.at) : (inAt ? Date.parse(inAt.at) : Date.parse(s.startsAt)) + i * partMs(s);
  return { start, end: start + partMs(s) };
}
const iso = (ms: number) => new Date(ms).toISOString();
/** "6:00 to 7:30 PM": workers think in times, not blocks. */
export const partRange = (s: Shift, i: number) => { const t = partTimes(s, i); return `${clock(iso(t.start))} to ${clock(iso(t.end))}`; };
/** "at 7:30 PM" for when part i is paid. */
export const paidAtWords = (s: Shift, i: number) => `at ${clock(iso(partTimes(s, i).end))}`;
/** How often pay arrives: "every 90 minutes", "every minute (demo)". */
export function payEvery(s: Shift): string {
  if (s.demoBlockSeconds) return s.demoBlockSeconds === 60 ? 'every minute (quick test)' : `every ${s.demoBlockSeconds} seconds (quick test)`;
  return `every ${hours(s.blockMinutes)}`;
}
/** One line for the pay: "$72, paid in 3 parts, every 90 minutes." */
export const payLine = (s: Shift) => s.blocks.length === 1
  ? `${money(shiftPayCents(s))}, paid when the shift ends.`
  : `${money(shiftPayCents(s))}, paid in ${s.blocks.length} parts as the shift goes, ${payEvery(s)}.`;

export function workerHeadline(s: Shift): string {
  const pay = money(shiftPayCents(s)), trip = money(tripCents(s));
  switch (s.state) {
    case 'PROPOSED': return 'for this shift. Not locked in yet.';
    case 'ACCEPTED': return s.autoLock && s.lockOpensAt && !s.demoBlockSeconds
      ? `Your ${pay} will be locked in at ${clock(s.lockOpensAt)}. Wait for it before you leave.`
      : `${s.firm.name} has not locked in your ${pay}. This screen will change the moment they do.`;
    case 'SETTING_ASIDE': return `Locking in your ${pay} now.`;
    case 'SET_ASIDE': return tripCents(s) ? `${pay} is locked in for you. If they cancel ${lateWords(s)}, ${trip} is yours for the trip.` : `${pay} is locked in for you.`;
    case 'IN_PROGRESS': {
      const b = currentBlock(s);
      if (b?.state === 'STARTED') return `Working ${partRange(s, b.i)}. ${money(paidCents(s))} paid so far.`;
      return `Your work time is over. ${money(paidCents(s))} paid so far, the rest is on its way.`;
    }
    case 'CANCELLED_LATE':
      if (s.lateUnfunded) return 'They cancelled before your pay was locked in. Nothing was locked in, so nothing is owed. It goes on their record.';
      if (s.notLetIn) return `The shift did not start after you arrived. ${trip}, for the trip.`;
      if (s.trip?.state === 'RETURNED') return `They cancelled. The ${trip} trip pay was not collected in time and went back.`;
      if (s.trip && isPaid(s.trip)) return `They cancelled late. ${trip} for your trip is in your wallet. You did not have to ask.`;
      return `They cancelled late. ${trip} for your trip is on its way.`;
    case 'CANCELLED_EARLY': return 'They cancelled in time. Nothing is owed.';
    case 'DONE': return `Finished. ${money(paidCents(s))} paid.`;
    case 'NO_SHOW': return 'You did not clock in. The pay went back to the firm.';
    case 'DISPUTED': return 'The firm says you were not at the door. The trip pay went back to them, and the shift is marked as disputed on their record and yours.';
    case 'NOT_FUNDED': return "Your pay could not be locked in. Don't travel.";
  }
}

export function firmHeadline(s: Shift): string {
  const who = workerName(s);
  switch (s.state) {
    case 'PROPOSED': return 'Waiting for someone to accept.';
    case 'ACCEPTED': return `${who} accepted. Lock in ${money(lockCents(s))}.`;
    case 'SETTING_ASIDE': return 'Locking in the pay.';
    case 'SET_ASIDE': return s.arrivedAt ? `${who} is at the door. Show the door code.` : 'Pay locked in.';
    case 'IN_PROGRESS': {
      const b = currentBlock(s);
      if (b?.state === 'STARTED') return `${who} is working, ${partRange(s, b.i)}.`;
      return `The work time is over. Paying ${who}: ${money(paidCents(s))} of ${money(shiftPayCents(s))} paid so far.`;
    }
    case 'CANCELLED_LATE':
      if (s.lateUnfunded) return 'Cancelled late, before the pay was locked in. Nothing was locked in, but it counts on your record.';
      if (s.notLetIn) return `${who} was at the door and the shift did not start. ${money(tripCents(s))} goes to ${who}, the rest comes back.`;
      return `Cancelled late. ${money(tripCents(s))} goes to ${who}, the rest comes back.`;
    case 'CANCELLED_EARLY': return 'Cancelled in time. Everything comes back.';
    case 'DONE': return 'Finished. Receipt ready.';
    case 'NO_SHOW': return 'Nobody clocked in. Everything came back to you.';
    case 'DISPUTED': return 'You said nobody was at the door. The trip pay came back to you, and the shift is marked as disputed on your record and the worker\'s.';
    case 'NOT_FUNDED': return 'We could not lock in the pay. Nothing was taken.';
  }
}

/** What the worker sees for one block: waiting, working, on its way, paid, returned. */
export function holdWord(h: Hold): string {
  switch (h.state) {
    case 'PROPOSED': case 'SET_ASIDE': return 'waiting';
    case 'STARTED': return 'working';
    case 'DUE': case 'PAYING': return 'on its way';
    case 'PAID_WORKER': case 'CLAIMED': return 'paid';
    case 'RETURNED': return 'returned';
    case 'REVIEW': return 'We are checking this payment';
  }
}

/** The firm sees a little more about where its money is. */
export function firmHoldWord(h: Hold): string {
  switch (h.state) {
    case 'PROPOSED': return 'not locked in';
    case 'SET_ASIDE': return 'locked in';
    case 'STARTED': return 'working';
    case 'DUE': case 'PAYING': return 'being paid';
    case 'PAID_WORKER': return 'paid';
    case 'CLAIMED': return 'paid';
    case 'RETURNED': return 'came back to you';
    case 'REVIEW': return 'We are checking this payment';
  }
}

export const FINAL: Shift['state'][] = ['CANCELLED_LATE', 'CANCELLED_EARLY', 'DONE', 'NO_SHOW', 'DISPUTED', 'NOT_FUNDED'];

/** "Tue 15 Dec" */
export const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
/** "2:04 PM" */
export const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
/** "Tue 15 Dec, 2:04 PM" */
export const when = (iso: string) => `${day(iso)}, ${clock(iso)}`;
/** The start to show: once the worker has clocked in, the real start (a demo shift starts when the code is entered). */
export const startLine = (s: Shift) => {
  const inAt = s.events.find(e => e.kind === 'clocked_in')?.at;
  return inAt ? `Started ${when(inAt)}` : when(s.startsAt);
};

export function blockLength(s: Shift): string {
  if (s.demoBlockSeconds) return `${s.demoBlockSeconds} seconds each (quick test)`;
  const m = s.blockMinutes;
  return m % 60 === 0 ? `${m / 60} hour${m === 60 ? '' : 's'} each` : `${m} minutes each`;
}

/** Latest time the worker can start: one part's length (at least 5 minutes on a quick test) after the start (or after the lock-in, if that came later).
 *  After it the server closes the shift as nobody clocked in, unless the worker said they were at the door. */
export const startBy = (s: Shift) => {
  // Same rule as server/engine.mjs: one part on a real shift, at least 5 minutes on a quick test.
  const len = s.demoBlockSeconds ? Math.max(s.demoBlockSeconds * 1000, 5 * 60000) : s.blockMinutes * 60000;
  const locked = s.events.find(e => e.kind === 'set_aside')?.at;
  return new Date(Math.max(Date.parse(s.startsAt), locked ? Date.parse(locked) : 0) + len).toISOString();
};
/** "7:00 PM" today, or "Fri 18 Dec, 7:00 PM" on another day. */
export const timeOrDay = (iso: string) => new Date(iso).toDateString() === new Date().toDateString() ? clock(iso) : when(iso);
