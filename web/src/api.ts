import { noteServerDate } from './clock';
// Everything the screens need from the backend. Shapes follow "The contract between us".
// The app is served from the same address as the API, so every path is relative.

export type ShiftState =
  | 'PROPOSED' | 'ACCEPTED' | 'SETTING_ASIDE' | 'SET_ASIDE' | 'IN_PROGRESS'
  | 'CANCELLED_LATE' | 'CANCELLED_EARLY' | 'DONE' | 'NO_SHOW' | 'DISPUTED' | 'NOT_FUNDED';

export type HoldState =
  | 'PROPOSED' | 'SET_ASIDE' | 'STARTED' | 'DUE' | 'PAYING'
  | 'PAID_WORKER' | 'CLAIMED' | 'RETURNED' | 'REVIEW';

export interface Hold { i: number; payCents: number; hash: string | null; state: HoldState; hasInvoice?: boolean }
export interface ShiftEvent { seq: number; shiftId?: string; kind: string; text?: string; at: string; block?: number }

export interface Shift {
  id: string;
  firm: { id: string; name: string };
  title: string;
  place: string;
  startsAt: string;
  blockMinutes: number;
  cutoffMinutes: number;
  autoLock?: boolean; lockOpensAt?: string; details?: string; hasContact?: boolean;
  payPerBlockCents: number;
  feeCents: number;
  lockCents?: number;
  demoBlockSeconds?: number | null;
  openBy?: string | null;
  worker: { name: string } | null;
  state: ShiftState;
  trip?: Hold | null;
  blocks: Hold[];
  totals?: { setAsideCents: number; paidCents: number; returnedCents: number };
  events: ShiftEvent[];
  lockMode?: 'all' | 'rolling';
  arrivedAt?: string | null;
  /** The worker said they were at the door and the shift never started: trip pay is owed. */
  notLetIn?: boolean;
  /** Cancelled late before the pay was locked in: nothing was locked, nothing is owed. */
  lateUnfunded?: boolean;
  /** Who funded it: our demo firm node, or the firm's own Fiber wallet. */
  payer?: 'own' | 'demo';
  /** While a firm pays from its own wallet: the hold invoices to pay, and the deadline. */
  payTheseInvoices?: { item: string; cents: number; invoice: string; paid: boolean }[];
  payBy?: string | null;
  mock?: boolean;
}

export interface ProofSummary {
  shifts: number; blocksPaid: number; paidCents: number; returned: number; review: number; tripsPaid: number;
  lateCancels: { total: number; tripPaid: number; notCollectedByWorker: number; beforePayWasSetAside: number; review: number; stillOpen: number };
  secondsToSetAsideMedian: number | null; secondsPayWaitedMedian: number | null; secondsPayWaitedLongest: number | null; since: string | null;
}

export interface FirmRecord {
  firmId: string; shifts: number; setAside: number; cancelledLate: number; noShows?: number; disputedArrivals?: number;
  cellTxHash?: string | null; mock?: boolean;
}

/** A team booked with one post: one shift per worker, one firm key for all. */
export interface RosterView {
  roster: string; title: string; startsAt: string; slots: number;
  accepted: number; setAside: number; working: number; done: number; cancelledLate: number; paidCents: number;
  shifts: { id: string; state: ShiftState; worker: string | null; testPhone: boolean; paidCents: number }[];
}
export interface RosterPosted { roster: string; firmKey: string; slots: { shiftId: string; inviteUrl: string; doorCode: string }[] }

/** A shift's signed receipt. Anyone can check it: our Ed25519 signature, and sha256(preimage) = hash for each payment. */
export interface Receipt { signature: string; items: { kind: string; i?: number; cents: number; state: string; hash: string; preimage?: string }[]; [k: string]: unknown }

export interface ProofRun { shiftId: string; state: ShiftState; blocks: Hold[]; trip?: Hold | null; events: ShiftEvent[] }

export class ApiError extends Error {
  constructor(public code: string, message: string, public status = 0) { super(message); }
}

async function call<T>(path: string, body?: unknown, key?: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch('/api' + path, body === undefined ? (key ? { headers: { authorization: 'Bearer ' + key } } : undefined) : {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(key ? { authorization: 'Bearer ' + key } : {}) },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError('offline', 'We could not reach Hourfast. Check your connection and try again.');
  }
  noteServerDate(res.headers.get('date'));
  let data: any = null;
  try { data = await res.json(); } catch { /* not JSON */ }
  if (!res.ok || (data && data.error)) {
    throw new ApiError(data?.error || 'server', data?.message || 'Something went wrong on our side. Please try again.', res.status);
  }
  return data as T;
}

export interface NewShift {
  firmName: string; title: string; place: string; startsAt: string;
  blocks: number; blockMinutes: number; payPerBlockCents: number; tripPayCents: number;
  cutoffMinutes: number; autoLock?: boolean; details?: string; contact?: string; demoBlockSeconds?: number; lockMode?: 'all' | 'rolling';
}

export const api = {
  post: (s: NewShift) => call<{ shift: Shift; doorCode: string; inviteUrl: string; firmKey?: string }>('/shifts', s),
  contact: (id: string, key: string) => call<{ contact: string }>(`/shifts/${id}/contact`, undefined, key),
  get: (id: string) => call<{ shift: Shift }>('/shifts/' + id),
  accept: (id: string, workerName: string, hashes: string[], workerLock?: string) =>
    call<{ shift: Shift; workerKey?: string }>(`/shifts/${id}/accept`, { workerName, hashes, ...(workerLock ? { workerLock } : {}) }),
  borrow: (id: string, firmKey?: string) => call<{ shift: Shift; workerKey: string; doorCode: string }>(`/shifts/${id}/test-phone`, {}, firmKey),
  arrived: (id: string, key?: string) => call<{ shift: Shift }>(`/shifts/${id}/arrived`, {}, key),
  disputeArrival: (id: string, key: string) => call<{ shift: Shift }>(`/shifts/${id}/dispute-arrival`, {}, key),
  autoLock: (id: string, key: string, on: boolean) => call<{ shift: Shift }>(`/shifts/${id}/auto-lock`, { on }, key),
  setAside: (id: string, key?: string, payWith?: 'own') => call<{ shift: Shift }>(`/shifts/${id}/set-aside`, payWith ? { payWith } : {}, key),
  clockIn: (id: string, doorCode: string, key?: string) => call<{ shift: Shift }>(`/shifts/${id}/clock-in`, { doorCode }, key),
  cancel: (id: string, key?: string) => call<{ shift: Shift }>(`/shifts/${id}/cancel`, {}, key),
  endEarly: (id: string, key?: string) => call<{ shift: Shift }>(`/shifts/${id}/end-early`, {}, key),
  postRoster: (s: NewShift & { slots: number }) => call<RosterPosted>('/rosters', s),
  roster: (id: string) => call<RosterView>('/rosters/' + id),
  rosterAll: (id: string, what: 'set-aside' | 'cancel', key?: string) =>
    call<RosterView & { done: { shiftId: string; ok: boolean; message?: string }[] }>(`/rosters/${id}/${what}`, {}, key),
  record: (firmId: string) => call<FirmRecord>(`/firms/${firmId}/record`),
  proof: () => call<{ shifts: ProofRun[]; mock?: boolean }>('/proof'),
  summary: () => call<ProofSummary>('/proof/summary'),
  receipt: (id: string) => call<Receipt>(`/shifts/${id}/receipt`),
  receiptKey: () => call<{ alg: string; x: string }>('/receipts/key'),
  demoStatus: () => call<{ lastBreak: { what: string; at: string } | null; testPhonesFree?: number }>('/demo/status'),
  /** Really stops our payment desk or the backend, for judges. At most once a minute. */
  breakIt: (what: 'desk' | 'backend', shiftId: string, firmKey?: string) => call<{ ok: true; stopped: string; note: string }>('/demo/break', { what, shiftId }, firmKey),
};

// Keys stay on the device that received them. These live beside the wallet's own storage,
// which must never be cleared.
interface FirmSaved { firmKey?: string; doorCode: string }
interface WorkerSaved { workerKey?: string; name: string }
const read = <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
export const saved = {
  firm: (id: string) => read<FirmSaved>('hf.firm.' + id),
  setFirm: (id: string, v: FirmSaved) => localStorage.setItem('hf.firm.' + id, JSON.stringify(v)),
  worker: (id: string) => read<WorkerSaved>('hf.worker.' + id),
  setWorker: (id: string, v: WorkerSaved) => localStorage.setItem('hf.worker.' + id, JSON.stringify(v)),
  firmName: () => localStorage.getItem('hf.firmName') || '',
  setFirmName: (n: string) => localStorage.setItem('hf.firmName', n),
  workerName: () => localStorage.getItem('hf.workerName') || '',
  setWorkerName: (n: string) => localStorage.setItem('hf.workerName', n),
  roster: (id: string) => read<RosterSaved>('hf.roster.' + id),
  setRoster: (id: string, v: RosterSaved) => localStorage.setItem('hf.roster.' + id, JSON.stringify(v)),
};
interface RosterSaved { firmKey: string; slots: { shiftId: string; inviteUrl: string; doorCode: string }[] }

// Live updates: on every event, fetch the shift again. If the stream drops, fetch every 3 seconds.
export function watchShift(id: string, onShift: (s: Shift) => void, onError: (e: ApiError) => void): () => void {
  let stopped = false, es: EventSource | null = null, poll: number | undefined, retry: number | undefined;
  const refresh = () => api.get(id).then(r => { if (!stopped) onShift(r.shift); }, e => { if (!stopped) onError(e); });
  const startPolling = () => { if (!poll) poll = window.setInterval(refresh, 3000); };
  const stopPolling = () => { if (poll) { clearInterval(poll); poll = undefined; } };
  const open = () => {
    if (stopped) return;
    try { es = new EventSource('/api/events?shift=' + encodeURIComponent(id)); } catch { startPolling(); return; }
    es.addEventListener('update', refresh);
    es.onmessage = refresh;
    es.onopen = () => { stopPolling(); refresh(); };
    es.onerror = () => { es?.close(); es = null; startPolling(); retry = window.setTimeout(open, 10000); };
  };
  const wake = () => { if (document.visibilityState === 'visible') refresh(); };
  refresh(); open();
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('online', refresh);
  return () => {
    stopped = true; es?.close(); stopPolling(); clearTimeout(retry);
    document.removeEventListener('visibilitychange', wake);
    window.removeEventListener('online', refresh);
  };
}
