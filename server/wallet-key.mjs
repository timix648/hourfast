import { ccc } from '@ckb-ccc/core'; import { existsSync, readFileSync, writeFileSync } from 'node:fs'; import { randomBytes } from 'node:crypto';
export async function wallet(name) { const f = `/root/hourfast-nodes/secrets/${name}.ckb`; if (!existsSync(f)) writeFileSync(f, '0x' + randomBytes(32).toString('hex'), { mode: 0o600 });
  const client = new ccc.ClientPublicTestnet({ url: 'https://testnet.ckb.dev/rpc' }); const signer = new ccc.SignerCkbPrivateKey(client, readFileSync(f, 'utf8').trim());
  const a = await signer.getRecommendedAddressObj(); return { client, signer, address: a.toString(), lock: { code_hash: a.script.codeHash, hash_type: a.script.hashType, args: a.script.args } }; }
if (import.meta.main && process.argv[2]) { const w = await wallet(process.argv[2]); console.log(w.address, JSON.stringify(w.lock)); }
