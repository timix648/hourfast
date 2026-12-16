// Hourfast worker wallet for the browser. Bundled to /wallet/wallet.js by wallet/build.mjs.
// Testnet only. Keys and secrets stay in this browser. The unlock password is made here and kept beside them,
// so this protects against our server, not against someone holding the unlocked phone.
import { BrowserStorage, fiberlsp, FiberLspEvent } from 'fiber-lsp-sdk';
import { ccc } from '@ckb-ccc/core'; import { JsonRpcTransformers } from '@ckb-ccc/core/advanced';
import { step, finished } from './core.mjs'; import { checkFirm } from './check.mjs'; import { publishWorkerRecord, checkWorker } from './worker-record.mjs'; import { unlock, supported, inUse } from './passkey.mjs'; import * as rec from './recovery.mjs'; import { checkIncome, challengeText } from './income.mjs';
const CKB = 'https://testnet.ckb.dev/rpc', K = 'hourfast.', hex = u => [...u].map(b => b.toString(16).padStart(2, '0')).join(''), rand = () => hex(crypto.getRandomValues(new Uint8Array(32))), bytes = h => Uint8Array.from(h.match(/../g), x => parseInt(x, 16)), sleep = ms => new Promise(r => setTimeout(r, ms));
const code = () => { let c = localStorage.getItem(K + 'code'); if (!c) { c = rec.newCode(); localStorage.setItem(K + 'code', c); } return c; }, shifts = () => JSON.parse(localStorage.getItem(K + 'shifts') || '{}');
const signer = () => new ccc.SignerCkbPrivateKey(new ccc.ClientPublicTestnet({ url: CKB }), '0x' + keep('ckb')), this_lock = async () => (await signer().getRecommendedAddressObj()).script.args;
const keep = k => { let v = localStorage.getItem(K + k); if (!v) { v = rand(); localStorage.setItem(K + k, v); } return v; };
const again = async (f, n = 6) => { for (let i = 1; ; i++) try { return await f(); } catch (e) { if (i >= n || !(e instanceof TypeError || ['TimeoutError', 'AbortError'].includes(e.name))) throw e; await sleep(Math.min(1000 * i, 4000)); } }; // phones lose signal, so every request here is safe to repeat
const ckb = (method, params) => again(async () => { const r = await (await fetch(CKB, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: 1, jsonrpc: '2.0', method, params }), signal: AbortSignal.timeout(20000) })).json(); if (r.error) throw Error(r.error.message); return r.result; });
const getTransaction = async h => { const r = await ckb('get_transaction', [h]); if (r?.tx_status.status !== 'committed') return null; const { hash, ...t } = r.transaction; return t; };
const chain = { getTransaction, getMedianTime: async () => (await ckb('get_blockchain_info', [])).median_time,
  getCell: async p => { const t = await getTransaction(p.tx_hash), i = Number(BigInt(p.index)); return t?.outputs[i] ? { output: t.outputs[i], data: t.outputs_data[i] } : null; },
  getLiveCell: async p => { const r = await ckb('get_live_cell', [p, true]); return r.status === 'live' ? { output: r.cell.output, data: r.cell.data.content } : null; } };
export function createWallet({ api = '', passkey = false } = {}) {
  const subs = new Set(); let status = 'offline', client, lspRef, tenant, loop = 0, joining, conf;
  const say = (s, m) => { status = s; subs.forEach(f => f(s, m)); };
  const call = (path, body, key) => again(async () => { const r = await fetch(api + '/api' + path, body ? { method: 'POST', headers: { 'content-type': 'application/json', ...(key ? { authorization: 'Bearer ' + key } : {}) }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) } : { signal: AbortSignal.timeout(20000) }); const d = await r.json(); if (!r.ok) throw Error(d.message); return d; });
  const ready = async () => (await client.listChannels()).find(c => c.ready && !c.closed);
  let healing = false;
  async function heal() { if (healing) return; healing = true; const gen = loop; say('starting', 'Reconnecting');
    try { const l = lspRef, id = tenant; client = undefined; lspRef = undefined; if (l && id) await l.cleanup(id).catch(() => {});
      for (let i = 1; !client && gen === loop; i++) { await sleep(Math.min(2000 * i, 15000)); await connect().catch(e => console.warn('wallet reconnect', e.message)); } if (client && gen === loop) say('online'); } // keeps trying until the hub answers, unless the wallet was stopped on purpose
    finally { healing = false; } }
  async function connect() {
    if (client) return; conf = await call('/wallet/config'); const at = new URL(api || location.origin, location.href), ws = new URL('/lsp/ws', at); ws.protocol = ws.protocol.replace('http', 'ws');
    // passkey: true asks for the phone's lock instead of keeping a password beside the keys. Existing wallets keep their method.
    const fresh = !localStorage.getItem(K + 'opened') && !localStorage.getItem(K + 'unlock'), lock = passkey && (inUse() || (fresh && await supported()));
    const onUnlock = async ({ reason }) => { if (lock) try { return await unlock(reason); } catch (e) { if (!e.fallback) throw e; } return keep('unlock'); };
    const lsp = new fiberlsp({ storage: new BrowserStorage({ name: 'hourfast', onUnlock }), chain, onConfirm: () => true });
    const fiberLsp = { rpcUrl: new URL('/lsp/rpc', at).href, wsUrl: ws.href, nodePublicKey: conf.lsp, network: { ...conf.network, minimumShutdownFee: BigInt(conf.network.minimumShutdownFee) } };
    const old = (await lsp.listTenants())[0]; // an existing wallet keeps the settings it was made with, so our updates cannot lock anyone out
    const t = await lsp.setup({ tenantId: old?.tenantId, fiberLsp: old?.fiberLsp ?? fiberLsp, registration: { register: p => call('/wallet/register', p) } });
    lspRef = lsp; tenant = t.tenantId; client = lsp.createClient(t.tenantId); client.on(FiberLspEvent.Error, e => console.warn('wallet', e.code || '', e.message));
    // A busy LSP can time out its credential check and answer "rejected". The SDK then pauses this wallet and marks the
    // credential for renewal. Restart the client after a short wait: setup() renews it with the same keys, and pay carries on.
    // If the line drops (no internet), the SDK retries on its own: tell the screen, and say online again once it is back.
    let dropped = false;
    client.on(FiberLspEvent.ConnectionChanged, e => { if (e.state === 'paused') heal(); else if (e.state === 'disconnected' && !healing) { dropped = true; say('starting', 'Reconnecting'); } else if (e.state === 'connected' && dropped) { dropped = false; if (!healing) say('online'); } });
  }
  async function open() {
    const cc = new ccc.ClientPublicTestnet({ url: CKB }), priv = '0x' + keep('ckb'), me = new ccc.SignerCkbPrivateKey(cc, priv), a = await me.getRecommendedAddressObj(), lock = { code_hash: a.script.codeHash, hash_type: a.script.hashType, args: a.script.args };
    say('starting', 'Getting test funds'); await call('/wallet/sponsor', { args: lock.args }); // safe to repeat, the server funds each wallet once
    for (let i = 0; ; i++) { if (Number((await ckb('get_cells_capacity', [{ script: lock, script_type: 'lock' }])).capacity) > 0) break; if (i && i % 10 === 0) await call('/wallet/sponsor', { args: lock.args }); if (i > 60) throw Error('Test funds are slow today. Please try again.'); await sleep(3000); }
    const w = { getFundingTerms: async () => ({ fundingAmount: BigInt(conf.terms.local), remoteFundingAmount: BigInt(conf.terms.remote), shutdownScript: lock, fundingLockScript: lock, fundingLockScriptCellDeps: [conf.lockDep], udtTypeScript: conf.udt, commitmentDelayEpoch: 1099511627777n, commitmentFeeRate: 1000n, fundingFeeRate: 1000n, closeFeeRate: 1000n, maxFundingFee: 100000000n, maxWalletDebit: 70000000000n }),
      verifyFunding: async tx => { for (const i of tx.inputs) if (!await chain.getCell(i.previous_output)) throw Error('unknown input'); return tx.inputs.map(i => i.previous_output); },
      signFundingTransaction: async tx => { const l = JsonRpcTransformers.scriptTo(lock); class Only extends ccc.SignerCkbPrivateKey { async getRelatedScripts() { return [{ script: l, cellDeps: [] }]; } }
        const x = JsonRpcTransformers.transactionTo({ ...tx, outputs: tx.outputs.map(o => ({ ...o, type: o.type ?? undefined })) }); await x.prepareSighashAllWitness(l, 65, cc); return { ...tx, witnesses: (await new Only(cc, priv).signOnlyTransaction(x)).witnesses }; } };
    say('starting', 'Opening your wallet'); for (let i = 0; ; i++) try { await client.openChannel({ wallet: w }); break; } catch (e) { if (i >= 8 || !['NETWORK', 'TIMEOUT', 'NOT_READY', 'RPC'].includes(e.code)) throw e; say('starting', 'Reconnecting'); await sleep(3000); } // the wallet resumes the same opening
    for (let i = 0; i < 150 && !await ready().catch(() => null); i++) { try { if ((await client.listChannels())[0]?.needsWallet) await client.openChannel({ wallet: w }); } catch (e) { console.warn('wallet retry', e.message); } await sleep(2000); }
    if (!await ready()) throw Error('Your wallet is taking too long. Please try again.');
  }
  return {
    join() { return joining ??= (async () => { try { say('starting', 'Starting'); await connect();
      if (localStorage.getItem(K + 'opened')) { say('starting', 'Reconnecting'); for (let i = 0; i < 60 && !await ready(); i++) await sleep(1000); if (!await ready()) throw Error('Your wallet is not answering yet. Please try again.'); } // never open a second wallet
      else if (!await ready()) await open(); localStorage.setItem(K + 'opened', '1'); say('online'); return { ready: true }; } catch (e) { joining = undefined; say('error', e.message); throw e; } })(); },
    // Secrets come from the recovery code, so a new phone with the code can still collect pay that has not arrived yet.
    async makeHashes(shiftId, count) { const k = K + 'secrets.' + shiftId, s = JSON.parse(localStorage.getItem(k) || 'null') ?? await Promise.all(Array.from({ length: count }, (_, i) => rec.secret(code(), shiftId, i))); localStorage.setItem(k, JSON.stringify(s));
      return Promise.all(s.map(async x => '0x' + hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes(x)))))); },
    recoveryCode: () => code(), // show once and ask the worker to write it down
    async saveBackup() { const box = await rec.seal(code(), { v: 1, shifts: shifts() }); await call('/wallet/backup', box); localStorage.setItem(K + 'backedUp', Date.now()); return true; },
    // On a new phone: returns the shifts that may still owe pay. Call startReceiving for each, one at a time.
    async restore(c) { const id = await rec.backupId(c), { box } = await call('/wallet/backup/' + id), d = await rec.unseal(c, box);
      localStorage.setItem(K + 'code', c.toUpperCase().trim()); localStorage.setItem(K + 'shifts', JSON.stringify(d.shifts));
      for (const [sid, x] of Object.entries(d.shifts)) localStorage.setItem(K + 'secrets.' + sid, JSON.stringify(await Promise.all(Array.from({ length: x.n }, (_, i) => rec.secret(c, sid, i)))));
      return Object.entries(d.shifts).map(([shiftId, x]) => ({ shiftId, workerKey: x.key })); },
    async startReceiving(shiftId, workerKey) { await this.join(); const my = ++loop, secrets = JSON.parse(localStorage.getItem(K + 'secrets.' + shiftId) || '[]');
      const all = shifts(); if (all[shiftId]?.key !== workerKey) { all[shiftId] = { key: workerKey, n: secrets.length }; localStorage.setItem(K + 'shifts', JSON.stringify(all)); this.saveBackup().catch(() => {}); }
      (async () => { while (my === loop) { try { const { shift } = await call('/shifts/' + shiftId); await step({ client, shift, secret: i => bytes(secrets[i]), lookup: async h => (await call('/hashes/' + h)).shift, send: (i, invoice) => call(`/shifts/${shiftId}/blocks/${i}/invoice`, { invoice }, workerKey) }); if (status !== 'online') say('online'); if (finished(shift) && !(await client.listPayments()).some(p => !p.complete)) break; } catch (e) { if (my === loop) { if (e.code === 'AUTH') { say('starting', 'Reconnecting'); heal(); } else say(e.code === 'FULL' ? 'full' : 'offline', e.message); } } await sleep(1000); } })(); },
    async canReceive(cents) { const r = await this.roomCents(); return { ok: r >= cents, roomCents: r }; }, // check before accepting a shift
    async roomCents() { await connect(); const c = await ready(); return c ? Number(c.remoteBalance / 1000000n) : 0; },
    async cashOut(cents) { await this.join(); if ((await client.listPayments()).some(p => !p.complete)) throw Error('Wait until your pay has arrived, then try again.'); // test money only: it goes back to us, standing in for a bank
      const { invoice } = await call('/wallet/cashout', { cents }), c = await ready(), p = await client.payInvoice({ channelId: c.channelId, invoice, maxFee: 1000000n });
      for (let i = 0; i < 60; i++) { const x = await client.getPayment({ paymentHash: p.paymentHash, direction: 'outgoing' }); if (x?.complete) { if (x.status !== 'Success') throw Error('Cash out did not go through. Nothing was taken.'); return true; } await sleep(1000); } throw Error('Cash out is taking long. Check again later.'); },
    lockedByPhone: () => inUse(),
    workerLock: async () => (await new ccc.SignerCkbPrivateKey(new ccc.ClientPublicTestnet({ url: CKB }), '0x' + keep('ckb')).getRecommendedAddressObj()).script.args, // send as workerLock on accept
    publishRecord: () => publishWorkerRecord(api || location.origin, new ccc.SignerCkbPrivateKey(new ccc.ClientPublicTestnet({ url: CKB }), '0x' + keep('ckb'))), // signed by the worker's own key
    checkWorker: lockArgs => checkWorker(api || location.origin, lockArgs),
    // Proof of income: a link anyone can check, and a signature on the reader's word that proves the worker holds the key.
    incomeLink: async () => new URL('/income.html?w=' + await this_lock(), api || location.origin).href,
    statementLink: async () => new URL('/api/workers/' + await this_lock() + '/statement.csv', api || location.origin).href, // for an accountant: every payment, signed by us
    proveIncome: async word => { const sig = await signer().signMessage(challengeText(word)); return btoa(JSON.stringify(sig)); }, // a short code the worker reads out or shows
    checkIncome: (lockArgs, o) => checkIncome(api || location.origin, lockArgs, o),
    checkFirm: firmId => checkFirm(api || location.origin, firmId), // reads CKB directly
    // Like switching the phone off: stops signing and receiving completely. Pay sent meanwhile waits at the LSP.
    async stop() { loop++; const l = lspRef, id = tenant; client = undefined; lspRef = undefined; joining = undefined; if (l && id) await l.cleanup(id).catch(() => {}); say('offline'); }, onStatus(cb) { subs.add(cb); cb(status); return () => subs.delete(cb); },
    async balanceCents() { await connect(); for (let i = 0; i < 10; i++) { const c = await ready().catch(() => null); if (c) { const v = Number(c.localBalance / 1000000n); localStorage.setItem(K + 'balance', v); return v; } await sleep(700); } return Number(localStorage.getItem(K + 'balance') || 0); } // busy signing: show the last known balance, never a false zero,
  };
}
