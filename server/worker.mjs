// A worker's phone, as a separate process. Keys and secrets live only in its own file.
// node worker.mjs <name> open | hashes <shift> <n> | invoice <shift> <i> <dollars> | on [seconds] | balance
import { MemoryStorage, fiberlsp, FiberLspEvent, debugRegisterTenant } from 'fiber-lsp-sdk';
import { ccc } from '@ckb-ccc/core'; import { JsonRpcTransformers } from '@ckb-ccc/core/advanced';
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs'; import { createHash, randomBytes } from 'node:crypto'; import v8 from 'node:v8';
import { wallet } from './wallet-key.mjs'; import { step, finished } from '../wallet/core.mjs'; import * as rec from '../wallet/recovery.mjs';
const [name, cmd, ...a] = process.argv.slice(2), S = '/var/lib/hourfast/secrets/', FILE = S + name + '.phone', CKB = 'https://testnet.ckb.dev/rpc', LSP = 'http://127.0.0.1:18227';
const UDT = JSON.parse(readFileSync('/var/lib/hourfast/susd.json')), hex = n => '0x' + BigInt(n).toString(16), log = (...x) => console.log(new Date().toISOString().slice(11, 23), ...x);
class PhoneStorage extends MemoryStorage {
  constructor() { super(); this.app = {}; if (existsSync(FILE)) { const d = v8.deserialize(readFileSync(FILE)); this.records = d.records; this.roots = d.roots; this.app = d.app; } }
  flush() { const t = FILE + '.' + process.pid + '.tmp'; writeFileSync(t, v8.serialize({ records: this.records, roots: this.roots, app: this.app }), { mode: 0o600 }); renameSync(t, FILE); /* one temp file per process, so two test phones never clobber each other */ }
  async commit(c, r) { await super.commit(c, r); this.flush(); }
}
const ckb = async (method, params) => { const r = await (await fetch(CKB, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: 1, jsonrpc: '2.0', method, params }), signal: AbortSignal.timeout(20000) })).json(); if (r.error) throw Error(method + ': ' + r.error.message); return r.result; };
const getTransaction = async h => { const r = await ckb('get_transaction', [h]); if (r?.tx_status.status !== 'committed') return null; const { hash, ...t } = r.transaction; return t; };
const chain = { getTransaction, getMedianTime: async () => (await ckb('get_blockchain_info', [])).median_time,
  getCell: async p => { const t = await getTransaction(p.tx_hash), i = Number(BigInt(p.index)); return t?.outputs[i] ? { output: t.outputs[i], data: t.outputs_data[i] } : null; },
  getLiveCell: async p => { const r = await ckb('get_live_cell', [p, true]); return r.status === 'live' ? { output: r.cell.output, data: r.cell.data.content } : null; } };
const net = JSON.parse(readFileSync('/var/lib/hourfast/network.json'));
const { lsp: _l, lockDep: _d, terms: _t, ...clean } = net, network = { ...clean, minimumShutdownFee: BigInt(net.minimumShutdownFee) };
const storage = new PhoneStorage();
const lsp = new fiberlsp({ storage, chain, onConfirm: () => true });
const fiberLsp = { rpcUrl: LSP, wsUrl: 'ws://127.0.0.1:18237', nodePublicKey: net.lsp, network };
const old = (await lsp.listTenants())[0], id = old?.tenantId; // an existing wallet keeps the settings it was made with
const t = await lsp.setup({ tenantId: id, fiberLsp: old?.fiberLsp ?? fiberLsp, registration: { register: params => debugRegisterTenant({ rpcUrl: LSP, token: readFileSync(S + 'operator.token', 'utf8').trim(), params }) } });
const c = lsp.createClient(t.tenantId);
c.on(FiberLspEvent.InvoiceChanged, p => log('invoice', p.status, p.complete ? 'complete' : '', Number(p.amount) / 1e8, p.failureReason ?? ''));
c.on(FiberLspEvent.Error, e => log('ERROR', e.code ?? '', e.message));
const usd = n => Number(n) / 1e8, ch = async () => (await c.listChannels()).find(x => x.ready && !x.closed), sleep = ms => new Promise(r => setTimeout(r, ms));
if (cmd === 'open') {
  const w = await wallet(name), T = net.terms, sponsorOnly = {
    getFundingTerms: async () => ({ fundingAmount: BigInt(T.local), remoteFundingAmount: BigInt(T.remote), shutdownScript: w.lock, fundingLockScript: w.lock, fundingLockScriptCellDeps: [net.lockDep], udtTypeScript: UDT, commitmentDelayEpoch: 1099511627777n, commitmentFeeRate: 1000n, fundingFeeRate: 1000n, closeFeeRate: 1000n, maxFundingFee: 100000000n, maxWalletDebit: 70000000000n }),
    verifyFunding: async tx => { for (const i of tx.inputs) if (!await chain.getCell(i.previous_output)) throw Error('unknown input'); return tx.inputs.map(i => i.previous_output); },
    signFundingTransaction: async tx => { const lock = JsonRpcTransformers.scriptTo(w.lock);
      class Only extends ccc.SignerCkbPrivateKey { async getRelatedScripts() { return [{ script: lock, cellDeps: [] }]; } }
      const s = new Only(w.client, readFileSync(S + name + '.ckb', 'utf8').trim()), x = JsonRpcTransformers.transactionTo({ ...tx, outputs: tx.outputs.map(o => ({ ...o, type: o.type ?? undefined })) });
      await x.prepareSighashAllWitness(lock, 65, w.client); return { ...tx, witnesses: (await s.signOnlyTransaction(x)).witnesses }; } };
  log('tenant', t.tenantId); const t0 = Date.now(); let o = await c.openChannel({ wallet: sponsorOnly }); log('opening', o.state, o.failureReason ?? '');
  for (let i = 0; i < 150; i++) { const x = await ch(); if (x) { log('READY', x.channelId, 'receive room $' + usd(x.remoteBalance), 'own $' + usd(x.localBalance), ((Date.now() - t0) / 1000).toFixed(0) + 's'); break; } if (i % 10 === 0) { o = (await c.listChannels())[0]; log(o?.state, o?.needsWallet ? 'needs wallet' : '', o?.failureReason ?? ''); if (o?.needsWallet) await c.openChannel({ wallet: sponsorOnly }); } await sleep(2000); }
} else if (cmd === 'setcode') { storage.app.code ??= rec.newCode(); storage.flush(); console.log(JSON.stringify(storage.app.code));
} else if (cmd === 'backup') { const [api, sid, key] = a, box = await rec.seal(storage.app.code, { v: 1, shifts: { [sid]: { key, n: storage.app[sid].length } } });
  const r = await fetch(api + '/api/wallet/backup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(box) }); console.log(JSON.stringify(await r.json()));
} else if (cmd === 'restore') { const [api, code] = a, { box } = await (await fetch(api + '/api/wallet/backup/' + await rec.backupId(code))).json(), d = await rec.unseal(code, box); storage.app.code = code;
  for (const [sid, x] of Object.entries(d.shifts)) storage.app[sid] = await Promise.all(Array.from({ length: x.n }, (_, i) => rec.secret(code, sid, i))); storage.flush();
  console.log(JSON.stringify(Object.entries(d.shifts).map(([shiftId, x]) => ({ shiftId, workerKey: x.key }))));
} else if (cmd === 'hashes') {
  const P = storage.app[a[0]] ??= storage.app.code ? await Promise.all(Array.from({ length: +a[1] }, (_, i) => rec.secret(storage.app.code, a[0], i))) : Array.from({ length: +a[1] }, () => randomBytes(32).toString('hex')); storage.flush();
  console.log(JSON.stringify(P.map(x => '0x' + createHash('sha256').update(Buffer.from(x, 'hex')).digest('hex'))));
} else if (cmd === 'invoice') {
  const x = await ch(), P = storage.app[a[0]][+a[1]]; const r = await c.createInvoice({ channelId: x.channelId, amount: BigInt(Math.round(a[2] * 100)) * 1000000n, expirySeconds: 100800, finalTlcExpiryDeltaMs: 43200000, hashAlgorithm: 'sha256', preimage: Buffer.from(P, 'hex') });
  console.log(JSON.stringify({ invoice: r.invoice, hash: r.paymentHash }));
} else if (cmd === 'on') { log('phone on'); const end = Date.now() + (a[0] ?? 60) * 1000; while (Date.now() < end) { const p = (await c.listPayments()).filter(p => !p.complete); if (!p.length && a[1] !== 'stay') break; await sleep(300); } log('phone off, open items', (await c.listPayments()).filter(p => !p.complete).length);
} else if (cmd === 'work') { // what the phone does while the shift page is open: node worker.mjs ada work <shift> <api> <workerKey> <seconds>
  const [sid, api, key, secs] = a, end = Date.now() + secs * 1000; log('phone on');
  const send = async (i, invoice) => { const q = await fetch(`${api}/api/shifts/${sid}/blocks/${i}/invoice`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key }, body: JSON.stringify({ invoice }) }); if (!q.ok) throw Error(await q.text()); };
  while (Date.now() < end) {
    try { const { shift } = await (await fetch(`${api}/api/shifts/${sid}`)).json(); await step({ client: c, shift, secret: i => Buffer.from(storage.app[sid][i], 'hex'), send, log, lookup: async h => (await (await fetch(`${api}/api/hashes/${h}`)).json()).shift });
      if (finished(shift) && !(await c.listPayments()).some(p => !p.complete)) break; } catch (e) { log('retry:', e.message); }
    await sleep(700); }
  log('phone off');
} else if (cmd === 'serve') { // an always-on test phone: node worker.mjs judge1 serve <api> <port>. One process owns the wallet file,
  // so hashes, work and cash-out all happen here. It exits (and is restarted) only if its channel stays unusable or its login is refused.
  const [api, port] = a, http = await import('node:http'); let cur = null, ready = false, badSince = null, room = null, cashing = false;
  const hashesFor = async (sid, n) => { const P = storage.app[sid] ??= storage.app.code ? await Promise.all(Array.from({ length: n }, (_, i) => rec.secret(storage.app.code, sid, i))) : Array.from({ length: n }, () => randomBytes(32).toString('hex')); storage.flush(); return P.map(x => '0x' + createHash('sha256').update(Buffer.from(x, 'hex')).digest('hex')); };
  const send = sid => async (i, invoice) => { const q = await fetch(`${api}/api/shifts/${sid}/blocks/${i}/invoice`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + cur.key }, body: JSON.stringify({ invoice }) }); if (!q.ok) throw Error(await q.text()); };
  c.on(FiberLspEvent.Error, e => { if (/^(AUTH|-32999)$/.test(String(e.code)) || /auth|credential/i.test(e.message)) { log('login refused, restarting'); process.exit(3); } });
  http.createServer((rq, rs) => { let b = ''; rq.on('data', d => b += d); rq.on('end', () => { try { const j = b ? JSON.parse(b) : {}, out = x => { rs.writeHead(200, { 'content-type': 'application/json' }); rs.end(JSON.stringify(x)); };
    if (rq.url === '/status') return out({ ready, busy: !!cur, room });
    if (rq.url === '/hashes') return hashesFor(j.shift, j.n).then(out, e => { rs.writeHead(400); rs.end(e.message); });
    if (rq.url === '/assign') { cur = { sid: j.shift, key: j.key }; log('assigned', j.shift); return out({ ok: true }); }
    rs.writeHead(404); rs.end(); } catch (e) { rs.writeHead(400); rs.end(String(e.message)); } }); }).listen(+port, '127.0.0.1');
  log('serving on', port);
  (async () => { for (;;) { try { const x = await ch(); ready = !!x; room = x ? usd(x.remoteBalance) : null; } catch { ready = false; }
    if (ready) badSince = null; else if ((badSince ??= Date.now()) && Date.now() - badSince > 120000) { log('channel unusable for 2 minutes, restarting'); process.exit(4); }
    if (!cur && ready && room !== null && room < 10 && !cashing) { cashing = true; try { const x = await ch(), { invoice } = await (await fetch(api + '/api/wallet/cashout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cents: 2000 }) })).json(); await c.payInvoice({ channelId: x.channelId, invoice, maxFee: 1000000n }); log('cash out sent'); } catch (e) { log('cash out failed', e.message); } cashing = false; }
    await sleep(10000); } })();
  for (;;) { if (cur) try { const { shift } = await (await fetch(`${api}/api/shifts/${cur.sid}`)).json(), sid = cur.sid;
      await step({ client: c, shift, secret: i => Buffer.from(storage.app[sid][i], 'hex'), send: send(sid), log, lookup: async h => (await (await fetch(`${api}/api/hashes/${h}`)).json()).shift });
      if (finished(shift) && !(await c.listPayments()).some(p => !p.complete)) { log('finished', sid); cur = null; } } catch (e) { log('retry:', e.message); }
    await sleep(700); }
} else if (cmd === 'payinv') { // pay any invoice and report, then exit (the "phone" goes off): node worker.mjs judge1 payinv <invoice> [seconds]
  let x; for (let i = 0; i < 40 && !(x = await ch()); i++) await sleep(1500); const t = Date.now();
  try { const p = await c.payInvoice({ channelId: x.channelId, invoice: a[0], maxFee: 1000000n }); log('sent', p.paymentHash, p.status); for (let i = 0; i < (+a[1] || 20); i++) { const y = await c.getPayment({ paymentHash: p.paymentHash, direction: 'outgoing' }); log('status', y?.status, y?.complete ? 'complete' : '', ((Date.now() - t) / 1000).toFixed(1) + 's'); if (y?.complete) break; await sleep(1000); } }
  catch (e) { log('FAILED', e.code ?? '', e.message); }
} else if (cmd === 'chans') { for (let i = 0; i < 8; i++) { const l = await c.listChannels().catch(e => [{ error: e.message }]); log(JSON.stringify(l.map(x => x.error ? x : ({ ready: x.ready, closed: x.closed, state: x.state, local: String(x.localBalance), pending: x.pendingTlcs?.length ?? x.pending })))); await sleep(3000); }
} else if (cmd === 'cashout') { const x = await ch(), { invoice } = await (await fetch(a[1] + '/api/wallet/cashout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cents: +a[0] }) })).json(), t = Date.now();
  const p = await c.payInvoice({ channelId: x.channelId, invoice, maxFee: 1000000n }); for (let i = 0; i < 60; i++) { const y = await c.getPayment({ paymentHash: p.paymentHash, direction: 'outgoing' }); if (y?.complete) { log('cash out', y.status, ((Date.now() - t) / 1000).toFixed(1) + 's'); break; } await sleep(1000); }
} else if (cmd === 'prove') { const { challengeText } = await import('../wallet/income.mjs'); console.log(JSON.stringify(await (await wallet(name)).signer.signMessage(challengeText(a[0]))));
} else if (cmd === 'wtstatus') { let x; for (let i = 0; i < 40 && !(x = await ch()); i++) await sleep(1500); const r = await c.run(r => c.rpc(r, 'get_watchtower_signing_status', { channel_id: a[0] || x.channelId })).catch(e => ({ error: e.message, code: e.code })); console.log(JSON.stringify(r).slice(0, 1500));
} else if (cmd === 'lock') { console.log(JSON.stringify((await wallet(name)).lock.args));
} else if (cmd === 'publish') { const { publishWorkerRecord, checkWorker } = await import('../wallet/worker-record.mjs'), w = await wallet(name); console.log(JSON.stringify(await publishWorkerRecord(a[0], w.signer)));
} else if (cmd === 'checkworker') { const { checkWorker } = await import('../wallet/worker-record.mjs'); console.log(JSON.stringify(await checkWorker(a[0], (await wallet(name)).lock.args)));
} else if (cmd === 'balance') { /* the channel is briefly busy after our side restarts */ let x; for (let i = 0; i < 40 && !(x = await ch()); i++) await sleep(1500); console.log(JSON.stringify({ own: usd(x.localBalance), room: usd(x.remoteBalance) })); }
await lsp.cleanup(t.tenantId); process.exit(0);
