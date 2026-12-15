// Lets anyone check a firm's record against CKB without trusting our server. Used by the worker wallet.
const enc = new TextEncoder(), hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
export async function chain(entries) { let h = '0'.repeat(64); for (const e of entries) h = hex(await crypto.subtle.digest('SHA-256', enc.encode(h + JSON.stringify(e)))); return h; }
export async function checkFirm(api, firmId, ckb = 'https://testnet.ckb.dev/rpc') {
  const r = await (await fetch(`${api}/api/firms/${firmId}/record`)).json(); if (!r.cell) return { ok: false, why: 'No record on CKB yet.' };
  const q = await (await fetch(ckb, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: 1, jsonrpc: '2.0', method: 'get_cells', params: [{ script: r.cell.type, script_type: 'type' }, 'asc', '0x2'] }) })).json();
  const live = q.result?.objects?.[0]; if (!live) return { ok: false, why: 'The record cell was not found on CKB.' };
  const onChain = JSON.parse(new TextDecoder().decode(Uint8Array.from(live.output_data.slice(2).match(/../g), x => parseInt(x, 16)))), mine = r.entries.slice(0, onChain.shifts), head = await chain(mine);
  return { ok: head === onChain.head && onChain.firm === firmId, onChain, newer: r.entries.length - onChain.shifts, cell: live.out_point, why: head === onChain.head ? null : 'The log does not match what the firm put on CKB.' };
}
