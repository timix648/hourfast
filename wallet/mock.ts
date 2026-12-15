// Fake worker wallet with the same shape as the real one. Swap the import when wallet/index.ts lands.
export interface HourfastWallet {
  join(): Promise<{ ready: true }>;                              // opens the wallet on this phone
  makeHashes(shiftId: string, count: number): Promise<string[]>; // secrets stay on the phone, hashes are shared
  startReceiving(shiftId: string, workerKey: string): Promise<void>; // after join, when a shift page opens, and after the phone wakes
  stop(): Promise<void>;                                         // like switching the phone off: no signing at all
  onStatus(cb: (s: 'starting' | 'online' | 'offline' | 'full' | 'error', message?: string) => void): () => void; // 'full': show a Cash out button
  balanceCents(): Promise<number>;
  checkFirm(firmId: string): Promise<{ ok: boolean; why: string | null; onChain?: { shifts: number; setAside: number; cancelledLate: number; noShows: number } }>;
  lockedByPhone(): boolean;                                       // true when the phone's own lock protects the keys
  roomCents(): Promise<number>;
  canReceive(cents: number): Promise<{ ok: boolean; roomCents: number }>;  // call before accept: shift pay plus trip pay                                  // how much more this wallet can receive
  cashOut(cents: number): Promise<true>;                          // test money goes back to us, frees room
}
export function createMockWallet(): HourfastWallet {
  const subs = new Set<(s: any, m?: string) => void>();
  const say = (s: string) => subs.forEach(f => f(s));
  return {
    async join() { say('starting'); await new Promise(r => setTimeout(r, 1200)); say('online'); return { ready: true }; },
    async makeHashes(_id, n) {
      return Promise.all(Array.from({ length: n }, async () => {
        const d = await crypto.subtle.digest('SHA-256', crypto.getRandomValues(new Uint8Array(32)));
        return '0x' + [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
      }));
    },
    async startReceiving() { say('online'); }, async stop() { say('offline'); },
    onStatus(cb) { subs.add(cb); return () => { subs.delete(cb); }; },
    async balanceCents() { return 0; }, async roomCents() { return 3000; }, async canReceive(c: number) { return { ok: c <= 3000, roomCents: 3000 }; }, lockedByPhone() { return true; }, async checkFirm() { return { ok: true, why: null, onChain: { shifts: 12, setAside: 12, cancelledLate: 1, noShows: 0 } }; }, async cashOut() { return true as const; },
  };
}
