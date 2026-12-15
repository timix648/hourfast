// The worker's own record on CKB: a cell locked by the worker's key, so only they can change it, holding our signed
// statement of their history. Anyone can check our signature and that the history hashes to what the cell says.
import { ccc } from '@ckb-ccc/core';
import { chain } from './check.mjs';
const TYPE_ID = '0x00000000000000000000000000000000000000000000000000545950455f4944', CKB = 'https://testnet.ckb.dev/rpc';
const canonical = o => JSON.stringify(o, Object.keys(o).sort()), un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const rpc = async (method, params) => (await (await fetch(CKB, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: 1, jsonrpc: '2.0', method, params }) })).json()).result;
async function liveCell(lockArgs) { // the worker's record cell: their lock, with a Type ID type
  const r = await rpc('get_cells', [{ script: { code_hash: '0x9bd7e06f3ecf4be0f2fcd2188b23f1b9fcc88e5d4b65a8637b17723bbda3cce8', hash_type: 'type', args: lockArgs }, script_type: 'lock', filter: { script: { code_hash: TYPE_ID, hash_type: 'type', args: '0x' } } }, 'asc', '0x10']);
  return (r?.objects || []).map(o => ({ ...o, data: (() => { try { return JSON.parse(new TextDecoder().decode(Uint8Array.from(o.output_data.slice(2).match(/../g) || [], x => parseInt(x, 16)))); } catch { return null; } })() })).find(o => o.data?.app === 'hourfast-worker');
}
export async function publishWorkerRecord(api, signer) {
  const a = await signer.getRecommendedAddressObj(), me = a.script, r = await (await fetch(`${api}/api/workers/${me.args}/record`)).json();
  if (!r.counts.shifts) throw Error('No finished shifts to record yet.');
  const old = await liveCell(me.args), client = signer.client, data = ccc.bytesFrom(JSON.stringify(r.statement), 'utf8'), typeId = await client.getKnownScript(ccc.KnownScript.TypeId);
  if (old?.data?.head === r.statement.head) return { unchanged: true, cell: old.out_point };
  const tx = ccc.Transaction.from({ outputs: [{ lock: me }], outputsData: [data] });
  if (old) { tx.inputs.push(ccc.CellInput.from({ previousOutput: { txHash: old.out_point.tx_hash, index: old.out_point.index } })); tx.outputs[0].type = ccc.Script.from(old.output.type); }
  else tx.outputs[0].type = await ccc.Script.fromKnownScript(client, ccc.KnownScript.TypeId, '0x' + '00'.repeat(32));
  await tx.addCellDepInfos(client, typeId.cellDeps); await tx.completeInputsByCapacity(signer);
  if (!old) tx.outputs[0].type.args = ccc.hashTypeId(tx.inputs[0], 0);
  await tx.completeFeeBy(signer, 1500); return { txHash: await signer.sendTransaction(tx), counts: r.counts };
}
export async function checkWorker(api, lockArgs) { // what a firm runs before hiring someone
  const cell = await liveCell(lockArgs); if (!cell) return { ok: false, why: 'This worker has no record on CKB yet.' };
  const { signature, ...body } = cell.data, key = await (await fetch(`${api}/api/receipts/key`)).json();
  const pub = await crypto.subtle.importKey('jwk', { kty: 'OKP', crv: 'Ed25519', x: key.x }, { name: 'Ed25519' }, false, ['verify']);
  const signed = await crypto.subtle.verify('Ed25519', pub, un64(signature), new TextEncoder().encode(canonical(body)));
  const r = await (await fetch(`${api}/api/workers/${lockArgs}/record`)).json(), head = await chain(r.entries.slice(0, body.shifts));
  const ok = signed && body.worker === lockArgs && head === body.head;
  return { ok, signed, matchesHistory: head === body.head, onChain: body, cell: cell.out_point, why: ok ? null : !signed ? 'Our signature on this record is not valid.' : 'The history does not match the record.' };
}
