// The firm's public record on CKB: one cell, made unique by a Type ID, holding the hash of its whole closed-shift log.
// Anyone can rebuild the log from /api/firms/:id/record and compare its hash with the cell. We cannot quietly drop a bad week.
import { ccc } from '@ckb-ccc/core'; import { createHash } from 'node:crypto'; import { readFileSync, writeFileSync, existsSync } from 'node:fs'; import { wallet } from './wallet-key.mjs';
const DIR = process.env.HOURFAST_NODES || '/var/lib/hourfast', FILE = DIR + '/firm-record.json', MIN_GAP = 120000;
// A closed shift's line is frozen when it closes (s.rec), so a later fix by the operator adds events but never edits published history.
export const entry = s => s.rec ?? liveEntry(s);
export const liveEntry = s => ({ shift: s.id, state: s.state, startsAt: s.startsAt, setAside: !!s.setAsideAt, closedAt: s.closedAt,
  blocksPaid: s.blocks.filter(b => b.state === 'CLAIMED').length, blocksReturned: s.blocks.filter(b => b.state === 'RETURNED').length, tripPaid: s.trip?.state === 'CLAIMED', ...(s.notLetIn ? { notLetIn: true } : {}), ...(s.lateUnfunded ? { lateUnfunded: true } : {}) }); // flags only when true, so older entries hash the same
export const workerEntry = s => s.wrec ?? liveWorkerEntry(s);
export const liveWorkerEntry = s => ({ shift: s.id, firm: s.firm.id, state: s.state, closedAt: s.closedAt, blocksPaid: s.blocks.filter(b => b.state === 'CLAIMED').length, tripPaid: s.trip?.state === 'CLAIMED', paidCents: [...s.blocks, s.trip].filter(b => b?.state === 'CLAIMED').reduce((a, b) => a + b.payCents, 0) });
export const freeze = s => { s.rec ??= liveEntry(s); s.wrec ??= liveWorkerEntry(s); };
export const chain = es => es.reduce((h, e) => createHash('sha256').update(h + JSON.stringify(e)).digest('hex'), '0'.repeat(64)); // same rule as wallet/check.mjs
export const counts = es => ({ shifts: es.length, setAside: es.filter(e => e.setAside).length, cancelledLate: es.filter(e => e.state === 'CANCELLED_LATE').length, noShows: es.filter(e => e.state === 'NO_SHOW').length });
export class Record {
  constructor(list) { this.list = list; this.state = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {}; this.last = 0; this.busy = false; }
  log(firmId) { return this.list().filter(s => s.firm.id === firmId && s.closedAt).sort((a, b) => a.closedAt.localeCompare(b.closedAt) || a.id.localeCompare(b.id)).map(entry); }
  async tick(firmId = 'firm_demo') {
    if (this.busy || Date.now() - this.last < MIN_GAP) return; const es = this.log(firmId), head = chain(es);
    if (!es.length || head === this.state.head) return; this.busy = true; this.last = Date.now();
    try { await this.publish({ v: 1, app: 'hourfast', firm: firmId, head, ...counts(es) }); } catch (e) { console.error('record', e.message); } finally { this.busy = false; } }
  async publish(data) {
    const w = await wallet('firm'), me = ccc.Script.from({ codeHash: w.lock.code_hash, hashType: w.lock.hash_type, args: w.lock.args }), bytes = ccc.bytesFrom(JSON.stringify(data), 'utf8');
    const tx = ccc.Transaction.from({ outputs: [{ lock: me }], outputsData: [bytes] });
    if (this.state.typeArgs) { const type = await ccc.Script.fromKnownScript(w.client, ccc.KnownScript.TypeId, this.state.typeArgs), [old] = await collect(w.client.findCellsByType(type, true));
      if (!old) throw Error('record cell not found'); tx.inputs.push(ccc.CellInput.from({ previousOutput: old.outPoint })); tx.outputs[0].type = type; await tx.addCellDepInfos(w.client, (await w.client.getKnownScript(ccc.KnownScript.TypeId)).cellDeps); }
    else tx.outputs[0].type = await ccc.Script.fromKnownScript(w.client, ccc.KnownScript.TypeId, '0x' + '00'.repeat(32));
    await tx.completeInputsAll(w.signer); // the record key holds only a few coins, so use them all and send the change back
    if (!this.state.typeArgs) { tx.outputs[0].type.args = ccc.hashTypeId(tx.inputs[0], 0); await tx.addCellDepInfos(w.client, (await w.client.getKnownScript(ccc.KnownScript.TypeId)).cellDeps); }
    await tx.completeFeeBy(w.signer, 1500); const hash = await w.signer.sendTransaction(tx);
    this.state = { typeArgs: tx.outputs[0].type.args, txHash: hash, head: data.head, at: new Date().toISOString(), data };
    writeFileSync(FILE, JSON.stringify(this.state, null, 1)); console.log('record published', data.shifts, hash);
  }
}
const collect = async it => { const a = []; for await (const x of it) a.push(x); return a; };
