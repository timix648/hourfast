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
/** How long before the start the pay can be set aside. Demo shifts can be set aside at any time. */
export const SET_ASIDE_HOURS = 6;
export const workerName = (s: Shift) => s.worker?.name || 'The worker';

const PAID: HoldState[] = ['PAID_WORKER', 'CLAIMED'];
export const isPaid = (h: Hold) => PAID.includes(h.state);
export const paidCents = (s: Shift) => s.totals?.paidCents ?? s.blocks.filter(isPaid).reduce((a, b) => a + b.payCents, 0);

/** The block that is running, or being paid, right now. */
export const currentBlock = (s: Shift) =>
  s.blocks.find(b => b.state === 'STARTED') ?? s.blocks.find(b => ['DUE', 'PAYING', 'REVIEW'].includes(b.state)) ?? null;

/** The firm's late-cancel cut-off in words, e.g. "2 hours" or "90 minutes". */
export const hours = (m: number) => m % 60 === 0 ? `${m / 60} hour${m === 60 ? '' : 's'}` : `${m} minutes`;
/** What "late" means for this shift, so the worker never has to guess. */
export const lateWords = (s: Shift) => `less than ${hours(s.cutoffMinutes)} before`;

export function workerHeadline(s: Shift): string {
  const pay = money(shiftPayCents(s)), trip = money(tripCents(s));
  switch (s.state) {
    case 'PROPOSED': return `${pay} for this shift. Nothing is set aside yet.`;
    case 'ACCEPTED': return s.autoLock && s.lockOpensAt && !s.demoBlockSeconds ? `Accepted. Your pay will be set aside by itself at ${when(s.lockOpensAt)}. Don't travel before it shows.` : "Accepted. Waiting for the firm to set your pay aside. Don't travel yet.";
    case 'SETTING_ASIDE': return 'Setting your pay aside.';
    case 'SET_ASIDE': return tripCents(s) ? `${pay} set aside. If they cancel ${lateWords(s)}, ${trip} is yours for the trip.` : `${pay} set aside.`;
    case 'IN_PROGRESS': {
      const b = currentBlock(s), n = b ? b.i + 1 : s.blocks.filter(isPaid).length;
      return `Block ${n} of ${s.blocks.length}. ${money(paidCents(s))} paid so far.`;
    }
    case 'CANCELLED_LATE':
      if (s.lateUnfunded) return 'They cancelled before your pay was set aside. Nothing was set aside, so nothing is owed. It goes on their record.';
      if (s.notLetIn) return `The shift did not start after you arrived. ${trip}, for the trip.`;
      if (s.trip?.state === 'RETURNED') return `They cancelled. The ${trip} trip pay was not collected in time and went back.`;
      return `They cancelled. ${trip}, for the trip.`;
    case 'CANCELLED_EARLY': return 'They cancelled in time. Nothing is owed.';
    case 'DONE': return `Finished. ${money(paidCents(s))} paid.`;
    case 'NO_SHOW': return 'You did not clock in. The pay went back to the firm.';
    case 'DISPUTED': return 'The firm says you were not at the door. The trip pay went back to them, and the shift is marked as disputed on their record and yours.';
    case 'NOT_FUNDED': return "Your pay could not be set aside. Don't travel.";
  }
}

export function firmHeadline(s: Shift): string {
  const who = workerName(s);
  switch (s.state) {
    case 'PROPOSED': return 'Waiting for someone to accept.';
    case 'ACCEPTED': return `${who} accepted. Set aside ${money(lockCents(s))}.`;
    case 'SETTING_ASIDE': return 'Setting the pay aside.';
    case 'SET_ASIDE': return s.arrivedAt ? `${who} is at the door. Show the door code.` : 'Pay set aside.';
    case 'IN_PROGRESS': {
      const b = currentBlock(s), n = b ? b.i + 1 : s.blocks.filter(isPaid).length;
      return `${who} is here. Block ${n} of ${s.blocks.length}.`;
    }
    case 'CANCELLED_LATE':
      if (s.lateUnfunded) return 'Cancelled late, before the pay was set aside. Nothing was set aside, but it counts on your record.';
      if (s.notLetIn) return `${who} was at the door and the shift did not start. ${money(tripCents(s))} goes to ${who}, the rest comes back.`;
      return `Cancelled late. ${money(tripCents(s))} goes to ${who}, the rest comes back.`;
    case 'CANCELLED_EARLY': return 'Cancelled in time. Everything comes back.';
    case 'DONE': return 'Finished. Receipt ready.';
    case 'NO_SHOW': return 'Nobody clocked in. Everything came back to you.';
    case 'DISPUTED': return 'You said nobody was at the door. The trip pay came back to you, and the shift is marked as disputed on your record and the worker\'s.';
    case 'NOT_FUNDED': return 'We could not set the pay aside. Nothing was taken.';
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
    case 'PROPOSED': return 'not set aside';
    case 'SET_ASIDE': return 'set aside';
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
export const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
/** "Tue 15 Dec, 2:04 PM" */
export const when = (iso: string) => `${day(iso)}, ${clock(iso)}`;
/** The start to show: once the worker has clocked in, the real start (a demo shift starts when the code is entered). */
export const startLine = (s: Shift) => {
  const inAt = s.events.find(e => e.kind === 'clocked_in')?.at;
  return inAt ? `Started ${when(inAt)}` : when(s.startsAt);
};

export function blockLength(s: Shift): string {
  if (s.demoBlockSeconds) return `${s.demoBlockSeconds} seconds each (demo)`;
  const m = s.blockMinutes;
  return m % 60 === 0 ? `${m / 60} hour${m === 60 ? '' : 's'} each` : `${m} minutes each`;
}
