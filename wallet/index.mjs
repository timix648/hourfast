// Hourfast worker wallet for the browser. Bundled to /wallet/wallet.js by wallet/build.mjs.
// Testnet only. Keys and secrets stay in this browser. The unlock password is made here and kept beside them,
// so this protects against our server, not against someone holding the unlocked phone.
import { BrowserStorage, fiberlsp, FiberLspEvent } from 'fiber-lsp-sdk';
import { ccc } from '@ckb-ccc/core'; import { JsonRpcTransformers } from '@ckb-ccc/core/advanced';
import { step, finished } from './core.mjs';
const CKB = 'https://testnet.ckb.dev/rpc', K = 'hourfast.', hex = u => [...u].map(b => b.toString(16).padStart(2, '0')).join(''), rand = () => hex(crypto.getRandomValues(new Uint8Array(32))), bytes = h => Uint8Array.from(h.match(/../g), x => parseInt(x, 16)), sleep = ms => new Promise(r => setTimeout(r, ms));
const keep = k => { let v = localStorage.getItem(K + k); if (!v) { v = rand(); localStorage.setItem(K + k, v); } return v; };
const ckb = async (method, params) => { const r = await (await fetch(CKB, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: 1, jsonrpc: '2.0', method, params }), signal: AbortSignal.timeout(20000) })).json(); if (r.error) throw Error(r.error.message); return r.result; };
const getTransaction = async h => { const r = await ckb('get_transaction', [h]); if (r?.tx_status.status !== 'committed') return null; const { hash, ...t } = r.transaction; return t; };
const chain = { getTransaction, getMedianTime: async () => (await ckb('get_blockchain_info', [])).median_time,
  getCell: async p => { const t = await getTransaction(p.tx_hash), i = Number(BigInt(p.index)); return t?.outputs[i] ? { output: t.outputs[i], data: t.outputs_data[i] } : null; },
  getLiveCell: async p => { const r = await ckb('get_live_cell', [p, true]); return r.status === 'live' ? { output: r.cell.output, data: r.cell.data.content } : null; } };
export function createWallet({ api = '' } = {}) {
  const subs = new Set(); let status = 'offline', client, loop = 0, joining, conf;
  const say = (s, m) => { status = s; subs.forEach(f => f(s, m)); };
  const call = async (path, body, key) => { const r = await fetch(api + '/api' + path, body ? { method: 'POST', headers: { 'content-type': 'application/json', ...(key ? { authorization: 'Bearer ' + key } : {}) }, body: JSON.stringify(body) } : {}); const d = await r.json(); if (!r.ok) throw Error(d.message); return d; };
  const ready = async () => (await client.listChannels()).find(c => c.ready && !c.closed);
  async function connect() {
    if (client) return; conf = await call('/wallet/config'); const at = new URL(api || location.origin, location.href), ws = new URL('/lsp/ws', at); ws.protocol = ws.protocol.replace('http', 'ws');
    const lsp = new fiberlsp({ storage: new BrowserStorage({ name: 'hourfast', onUnlock: () => keep('unlock') }), chain, onConfirm: () => true });
    const fiberLsp = { rpcUrl: new URL('/lsp/rpc', at).href, wsUrl: ws.href, nodePublicKey: conf.lsp, network: { ...conf.network, minimumShutdownFee: BigInt(conf.network.minimumShutdownFee) } };
    const t = await lsp.setup({ tenantId: (await lsp.listTenants())[0]?.tenantId, fiberLsp, registration: { register: p => call('/wallet/register', p) } });
    client = lsp.createClient(t.tenantId); client.on(FiberLspEvent.Error, e => console.warn('wallet', e.code || '', e.message));
  }
  async function open() {
    const cc = new ccc.ClientPublicTestnet({ url: CKB }), priv = '0x' + keep('ckb'), me = new ccc.SignerCkbPrivateKey(cc, priv), a = await me.getRecommendedAddressObj(), lock = { code_hash: a.script.codeHash, hash_type: a.script.hashType, args: a.script.args };
    say('starting', 'Getting test funds'); await call('/wallet/sponsor', { args: lock.args }); // safe to repeat, the server funds each wallet once
    for (let i = 0; ; i++) { if (Number((await ckb('get_cells_capacity', [{ script: lock, script_type: 'lock' }])).capacity) > 0) break; if (i > 60) throw Error('Test funds are slow today. Please try again.'); await sleep(3000); }
    const w = { getFundingTerms: async () => ({ fundingAmount: BigInt(conf.terms.local), remoteFundingAmount: BigInt(conf.terms.remote), shutdownScript: lock, fundingLockScript: lock, fundingLockScriptCellDeps: [conf.lockDep], udtTypeScript: conf.udt, commitmentDelayEpoch: 1099511627777n, commitmentFeeRate: 1000n, fundingFeeRate: 1000n, closeFeeRate: 1000n, maxFundingFee: 100000000n, maxWalletDebit: 70000000000n }),
      verifyFunding: async tx => { for (const i of tx.inputs) if (!await chain.getCell(i.previous_output)) throw Error('unknown input'); return tx.inputs.map(i => i.previous_output); },
      signFundingTransaction: async tx => { const l = JsonRpcTransformers.scriptTo(lock); class Only extends ccc.SignerCkbPrivateKey { async getRelatedScripts() { return [{ script: l, cellDeps: [] }]; } }
        const x = JsonRpcTransformers.transactionTo({ ...tx, outputs: tx.outputs.map(o => ({ ...o, type: o.type ?? undefined })) }); await x.prepareSighashAllWitness(l, 65, cc); return { ...tx, witnesses: (await new Only(cc, priv).signOnlyTransaction(x)).witnesses }; } };
    say('starting', 'Opening your wallet'); await client.openChannel({ wallet: w });
    for (let i = 0; i < 120 && !await ready(); i++) { if ((await client.listChannels())[0]?.needsWallet) await client.openChannel({ wallet: w }); await sleep(2000); }
    if (!await ready()) throw Error('Your wallet is taking too long. Please try again.');
  }
  return {
    join() { return joining ??= (async () => { try { say('starting', 'Starting'); await connect(); if (!await ready()) await open(); say('online'); return { ready: true }; } catch (e) { joining = undefined; say('error', e.message); throw e; } })(); },
    async makeHashes(shiftId, count) { const k = K + 'secrets.' + shiftId, s = JSON.parse(localStorage.getItem(k) || 'null') ?? Array.from({ length: count }, rand); localStorage.setItem(k, JSON.stringify(s));
      return Promise.all(s.map(async x => '0x' + hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes(x)))))); },
    async startReceiving(shiftId, workerKey) { await this.join(); const my = ++loop, secrets = JSON.parse(localStorage.getItem(K + 'secrets.' + shiftId) || '[]');
      (async () => { while (my === loop) { try { const { shift } = await call('/shifts/' + shiftId); await step({ client, shift, secret: i => bytes(secrets[i]), send: (i, invoice) => call(`/shifts/${shiftId}/blocks/${i}/invoice`, { invoice }, workerKey) }); if (status !== 'online') say('online'); if (finished(shift) && !(await client.listPayments()).some(p => !p.complete)) break; } catch (e) { if (my === loop) say('offline', e.message); } await sleep(1000); } })(); },
    stop() { loop++; }, onStatus(cb) { subs.add(cb); cb(status); return () => subs.delete(cb); },
    async balanceCents() { await connect(); const c = await ready(); return c ? Number(c.localBalance / 1000000n) : 0; },
  };
}
