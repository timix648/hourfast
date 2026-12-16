// Gives a new worker wallet its start: registration, test funds, and receiving room. Only this file uses the operator token for that.
import { ccc } from '@ckb-ccc/core'; import { readFileSync } from 'node:fs'; import { debugRegisterTenant } from 'fiber-lsp-sdk'; import { wallet } from './wallet-key.mjs'; import { rpc, UDT } from './nodes.mjs';
const DIR = process.env.HOURFAST_NODES || '/var/lib/hourfast', net = JSON.parse(readFileSync(DIR + '/network.json')), { lsp, lockDep, terms, ...network } = net, DAILY = Number(process.env.WALLETS_PER_DAY || 25), PER_IP = 6, ONE = 100000000n;
export const config = { lsp, lockDep, terms, network, udt: UDT };
const SELF = ['local', '144.91.116.230', ...(process.env.TEAM_IPS || '').split(',').filter(Boolean)]; // our own server's browser tests; the daily total still applies
export class Onboard {
  constructor(db, Bad) { this.Bad = Bad; db.exec('CREATE TABLE IF NOT EXISTS wallets(args TEXT PRIMARY KEY, ip TEXT, day TEXT, tx TEXT)'); this.db = db; this.queue = Promise.resolve(); this.seen = new Set(); }
  register(p) { const s = ['root_signer_pubkey', 'request_id', 'signed_at', 'signature']; if (!s.every(k => typeof p[k] === 'string' && p[k].length < 300)) throw new this.Bad(400, 'bad_input', 'That wallet request is not complete.');
    return debugRegisterTenant({ rpcUrl: 'http://127.0.0.1:18227', token: readFileSync(DIR + '/secrets/operator.token', 'utf8').trim(), params: Object.fromEntries(s.map(k => [k, p[k]])) }); }
  sponsor({ args }, ip) { if (!/^0x[0-9a-f]{40}$/.test(args || '')) throw new this.Bad(400, 'bad_input', 'That wallet address is not valid.');
    if (this.db.prepare('SELECT 1 FROM wallets WHERE args=?').get(args)) return { ok: true };
    const day = new Date().toISOString().slice(0, 10), n = this.db.prepare('SELECT count(*) c, coalesce(sum(ip=?),0) i FROM wallets WHERE day=?').get(ip, day);
    if (n.c >= DAILY) throw new this.Bad(429, 'limit', 'No more test wallets today. Please try again tomorrow.');
    if (n.i >= PER_IP && !SELF.includes(ip)) throw new this.Bad(429, 'limit', `Your network has made ${PER_IP} test wallets today. Reuse an open one, or try from another network.`);
    this.db.prepare('INSERT INTO wallets VALUES(?,?,?,NULL)').run(args, ip, day);
    // Answer now and fund in the background: phones drop long silent requests. One at a time, so two wallets never spend the same coins.
    this.queue = this.queue.then(() => this.send(args, tx => this.db.prepare('UPDATE wallets SET tx=? WHERE args=?').run(tx, args))).catch(e => { console.error('sponsor', e.message); this.db.prepare('DELETE FROM wallets WHERE args=? AND tx IS NULL').run(args); });
    return { ok: true }; }
  async send(args, sent) {
    const s = await wallet('sponsor'), type = ccc.Script.from({ codeHash: UDT.code_hash, hashType: UDT.hash_type, args: UDT.args }), mk = a => ccc.Script.from({ codeHash: s.lock.code_hash, hashType: s.lock.hash_type, args: a }), to = mk(args), me = mk(s.lock.args);
    const tx = ccc.Transaction.from({ outputs: [{ lock: to, type }, { lock: to, capacity: ccc.fixedPointFrom(600) }], outputsData: [ccc.numLeToBytes(ONE, 16), '0x'] });
    for (const d of [network.fundingCellDeps[2], network.fundingCellDeps[3]]) tx.cellDeps.push(ccc.CellDep.from({ outPoint: { txHash: d.out_point.tx_hash, index: d.out_point.index }, depType: d.dep_type === 'dep_group' ? 'depGroup' : 'code' }));
    let have = 0n; for await (const c of s.client.findCellsByLock(me, type, true)) { tx.addInput({ previousOutput: c.outPoint }); have += ccc.numLeFromBytes(ccc.bytesFrom(c.outputData).slice(0, 16)); if (have >= ONE) break; }
    if (have < ONE) throw Error('sponsor has no test dollars'); if (have > ONE) tx.addOutput({ lock: me, type }, ccc.numLeToBytes(have - ONE, 16));
    await tx.completeInputsByCapacity(s.signer); await tx.completeFeeBy(s.signer, 1500); const h = await s.signer.sendTransaction(tx); sent(h);
    for (let i = 0; i < 40; i++) { if ((await s.client.getTransaction(h))?.status === 'committed') break; await new Promise(r => setTimeout(r, 2000)); } return h;
  }
  async accept() { // our side of each new wallet's channel: receiving room in test dollars
    for (const c of (await rpc('T', 'list_channels', { only_pending: true })).channels) {
      if (this.seen.has(c.channel_id) || c.state.state_name !== 'NegotiatingFunding' || BigInt(c.remote_balance) !== BigInt(terms.local) || c.funding_udt_type_script?.args !== UDT.args) continue;
      this.seen.add(c.channel_id); await rpc('T', 'accept_channel', { temporary_channel_id: c.channel_id, funding_amount: '0x' + BigInt(terms.remote).toString(16) }).catch(e => console.error('accept', e.message)); }
  }
}
