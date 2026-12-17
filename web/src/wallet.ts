// The worker's wallet, supplied by Samuel at /wallet/wallet.js. It runs in this browser and keeps
// the worker's keys here. Never log what it returns, and never clear this site's storage.

export type WalletStatus = 'starting' | 'online' | 'offline' | 'error' | 'full';

export interface HourfastWallet {
  join(): Promise<{ ready: true }>;
  makeHashes(shiftId: string, count: number): Promise<string[]>;
  startReceiving(shiftId: string, workerKey?: string): Promise<void>;
  stop(): Promise<void> | void;
  onStatus(cb: (s: WalletStatus, message?: string) => void): () => void;
  balanceCents(): Promise<number>;
  /** Whether the wallet has room to receive this much. New test wallets start with $30 of room. */
  canReceive(cents: number): Promise<{ ok: boolean; roomCents: number }>;
  /** How much more the wallet can receive. */
  roomCents(): Promise<number>;
  /** Test money only: sends it back to Hourfast, standing in for the worker's bank. */
  cashOut(cents: number): Promise<unknown>;
  /** The worker's own CKB lock, sent on accept so the shift joins the worker's record. */
  workerLock(): Promise<string>;
  /** Show once and ask the worker to write it down. */
  recoveryCode(): string;
  /** On a new phone: the shifts that may still owe pay. */
  restore(code: string): Promise<{ shiftId: string; workerKey: string }[]>;
  /** A link anyone can open to see this worker's paid shifts (Samuel's /income.html). */
  incomeLink(): Promise<string>;
  /** A short code that proves this phone is the worker's, for the word the reader gives. */
  proveIncome(word: string): Promise<string>;
}

let loading: Promise<HourfastWallet> | null = null;

/** With the mock backend (npm run dev:mock) there is no real wallet: this one pretends, and its phone switch drives the mock. */
function mockWallet(): HourfastWallet {
  const subs = new Set<(s: WalletStatus, m?: string) => void>();
  let status: WalletStatus = 'offline', shift = '';
  const say = (s: WalletStatus, m?: string) => { status = s; subs.forEach(f => f(s, m)); };
  const phone = (online: boolean) => shift && fetch(`/api/demo/${shift}/phone`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ online }) }).catch(() => {});
  return {
    async join() { if (status !== 'online') { say('starting', 'Starting'); await new Promise(r => setTimeout(r, 800)); say('online'); } return { ready: true }; },
    async makeHashes(_id, n) {
      return Promise.all(Array.from({ length: n }, async () => {
        const d = await crypto.subtle.digest('SHA-256', crypto.getRandomValues(new Uint8Array(32)));
        return '0x' + [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
      }));
    },
    async startReceiving(id) { shift = id; await this.join(); phone(true); },
    stop() { phone(false); say('offline'); },
    onStatus(cb) { subs.add(cb); cb(status); return () => { subs.delete(cb); }; },
    async balanceCents() { return 0; },
    async canReceive() { return { ok: true, roomCents: 3000 }; },
    async roomCents() { return 3000; },
    async cashOut() { return { ok: true }; },
    async workerLock() { return ''; },
    recoveryCode: () => 'MOCK-MOCK-MOCK-MOCK-MOCK-MOCK-MOCK-MOCK',
    async restore() { return []; },
    async incomeLink() { return location.origin + '/income.html?w=mock'; },
    async proveIncome(word) { return btoa('mock:' + word); },
  };
}

// One tab at a time. The wallet SDK lets only one tab use the wallet, and a second tab just hangs on "Opening".
// So the newest tab that needs the wallet asks the others to let go, and they show "Hourfast is open in another tab".
const tabs = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('hourfast-wallet') : null;
const me = Math.random().toString(36).slice(2);
let elsewhere = false;
const elsewhereSubs = new Set<(v: boolean) => void>();
/** True once another tab has taken the wallet: this tab must not use it until reloaded. */
export function onElsewhere(cb: (v: boolean) => void): () => void { elsewhereSubs.add(cb); cb(elsewhere); return () => { elsewhereSubs.delete(cb); }; }
tabs?.addEventListener('message', async e => {
  const m = e.data as { kind: string; from: string; to?: string };
  if (m.kind !== 'claim' || m.from === me || !loading || elsewhere) return;
  elsewhere = true; elsewhereSubs.forEach(f => f(true));
  const held = loading; loading = Promise.reject(new Error('Hourfast is open in another tab.')); loading.catch(() => {});
  try { await (await held).stop(); } catch { /* it was not running */ }
  tabs.postMessage({ kind: 'released', from: me, to: m.from });
});
/** Ask other tabs to let go of the wallet; wait briefly for them. */
function claim(): Promise<void> {
  if (!tabs) return Promise.resolve();
  return new Promise(done => {
    let t = setTimeout(done, 700); // no answer: no other tab holds it
    const on = (e: MessageEvent) => { const m = e.data; if (m.kind === 'released' && m.to === me) { clearTimeout(t); tabs.removeEventListener('message', on); t = setTimeout(done, 500); } };
    tabs.addEventListener('message', on);
    tabs.postMessage({ kind: 'claim', from: me });
  });
}

export function getWallet(): Promise<HourfastWallet> {
  if (!loading && import.meta.env.VITE_WALLET === 'mock') loading = Promise.resolve(mockWallet());
  if (!loading) {
    const url = '/wallet/wallet.js';
    loading = claim().then(() => import(/* @vite-ignore */ url))
      .then((m: any) => m.createWallet() as HourfastWallet)
      .catch(() => { loading = null; throw new Error('Your wallet could not load. Check your connection and try again.'); });
  }
  return loading;
}
