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
  /** The worker's own CKB lock, sent on accept so the shift joins the worker's record. */
  workerLock(): Promise<string>;
  /** Show once and ask the worker to write it down. */
  recoveryCode(): string;
  /** On a new phone: the shifts that may still owe pay. */
  restore(code: string): Promise<{ shiftId: string; workerKey: string }[]>;
}

let loading: Promise<HourfastWallet> | null = null;

export function getWallet(): Promise<HourfastWallet> {
  if (!loading) {
    const url = '/wallet/wallet.js';
    loading = import(/* @vite-ignore */ url)
      .then((m: any) => m.createWallet() as HourfastWallet)
      .catch(() => { loading = null; throw new Error('Your wallet could not load. Check your connection and try again.'); });
  }
  return loading;
}
