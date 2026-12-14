// Gives a new worker wallet 1 SUSD (with its cell) and plain CKB for channel reserves. node sponsor.mjs <worker>
import { ccc } from '@ckb-ccc/core'; import { readFileSync } from 'node:fs'; import { wallet } from './wallet-key.mjs';
const s = await wallet('sponsor'), w = await wallet(process.argv[2]), u = JSON.parse(readFileSync('/root/hourfast-nodes/susd.json')), n = JSON.parse(readFileSync('/root/hourfast-nodes/network.json'));
const type = ccc.Script.from({ codeHash: u.code_hash, hashType: u.hash_type, args: u.args }), to = ccc.Script.from({ codeHash: w.lock.code_hash, hashType: w.lock.hash_type, args: w.lock.args }), me = ccc.Script.from({ codeHash: s.lock.code_hash, hashType: s.lock.hash_type, args: s.lock.args });
const tx = ccc.Transaction.from({ outputs: [{ lock: to, type }, { lock: to, capacity: ccc.fixedPointFrom(900) }], outputsData: [ccc.numLeToBytes(1_00000000n, 16), '0x'] });
for (const d of [n.fundingCellDeps[2], n.fundingCellDeps[3]]) tx.cellDeps.push(ccc.CellDep.from({ outPoint: { txHash: d.out_point.tx_hash, index: d.out_point.index }, depType: d.dep_type === 'dep_group' ? 'depGroup' : 'code' }));
let have = 0n; for await (const c of s.client.findCellsByLock(me, type, true)) { tx.addInput({ previousOutput: c.outPoint }); have += ccc.numLeFromBytes(ccc.bytesFrom(c.outputData).slice(0, 16)); if (have >= 1_00000000n) break; }
if (have < 1_00000000n) throw Error('sponsor has no SUSD'); if (have > 1_00000000n) tx.addOutput({ lock: me, type }, ccc.numLeToBytes(have - 1_00000000n, 16));
await tx.completeInputsByCapacity(s.signer); await tx.completeFeeBy(s.signer, 1500);
const h = await s.signer.sendTransaction(tx); console.log('sent', h); for (let i = 0; i < 60; i++) { if ((await s.client.getTransaction(h))?.status === 'committed') { console.log('committed'); process.exit(0); } await new Promise(r => setTimeout(r, 3000)); } process.exit(1);
