// Makes the LSP's token-signing key and one operator token. Testnet. Files stay outside the repo.
import { writeFileSync, existsSync, readFileSync } from 'node:fs';
import { generateKeyPairSync, createPrivateKey, createPublicKey } from 'node:crypto';
import { PrivateKey, Biscuit } from '@biscuit-auth/biscuit-wasm';
const d = '/root/hourfast-nodes/secrets/';
if (!existsSync(d + 'biscuit.key')) {
  const { privateKey } = generateKeyPairSync('ed25519');
  writeFileSync(d + 'biscuit.key', 'ed25519-private/' + Buffer.from(privateKey.export({ format: 'jwk' }).d, 'base64url').toString('hex'), { mode: 0o600 });
}
const pk = PrivateKey.fromString(readFileSync(d + 'biscuit.key', 'utf8').trim());
const der = Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), Buffer.from(readFileSync(d + 'biscuit.key', 'utf8').trim().split('/')[1], 'hex')]);
const pub = 'ed25519/' + Buffer.from(createPublicKey(createPrivateKey({ key: der, format: 'der', type: 'pkcs8' })).export({ format: 'jwk' }).x, 'base64url').toString('hex');
const b = Biscuit.builder();
for (const c of ['channels', 'graph', 'invoices', 'lsp', 'node', 'payments', 'peers']) { b.addCode(`read("${c}");`); if (c !== 'graph') b.addCode(`write("${c}");`); }
writeFileSync(d + 'operator.token', b.build(pk).toBase64(), { mode: 0o600 });
writeFileSync(d + 'biscuit.pub', pub); console.log('public key', pub);
