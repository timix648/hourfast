// Calls to our own Fiber nodes. E = firm, D = desk, T = LSP. Nothing here decides anything.
import { readFileSync } from 'node:fs';
const DIR = process.env.HOURFAST_NODES || '/root/hourfast-nodes', PORT = { T: 18227, D: 18228, E: 18229 };
const token = readFileSync(DIR + '/secrets/operator.token', 'utf8').trim();
export const UDT = JSON.parse(readFileSync(DIR + '/susd.json', 'utf8'));
export class NodeError extends Error {}
export async function rpc(n, method, params) {
  const r = await fetch(`http://127.0.0.1:${PORT[n]}`, { method: 'POST', signal: AbortSignal.timeout(20000), headers: { 'content-type': 'application/json', ...(n === 'T' ? { authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify({ id: 1, jsonrpc: '2.0', method, params: params ? [params] : [] }) });
  const d = await r.json(); if (d.error) throw new NodeError(`${n}.${method}: ${d.error.message}`); return d.result;
}
export const units = cents => '0x' + (BigInt(cents) * 1000000n).toString(16), ms = h => '0x' + Math.round(h * 3600000).toString(16);
const missing = e => { if (e instanceof NodeError && /not found/i.test(e.message)) return null; throw e; };
export const invoice = (n, h) => rpc(n, 'get_invoice', { payment_hash: h }).catch(missing);
export const payment = (n, h) => rpc(n, 'get_payment', { payment_hash: h }).catch(missing);
let lsp; export const lspKey = async () => lsp ??= (await rpc('T', 'node_info')).pubkey;
