// The one change we make to fiber-lsp-sdk 0.1.1: createInvoice may use a secret the app already made.
// The signer's checks are untouched. Stops loudly if the SDK changes.
import { readFileSync, writeFileSync } from 'node:fs';
const f = new URL('./node_modules/fiber-lsp-sdk/dist/client.js', import.meta.url), old = 'const preimage = randomBytes();';
const now = `const preimage = options.preimage === undefined ? randomBytes() : Uint8Array.from(options.preimage);
            check(preimage.length === 32, 'INVALID_ARGUMENT', 'Invoice preimage must be 32 bytes');`;
let s = readFileSync(f, 'utf8');
if (s.includes('options.preimage')) console.log('already patched');
else if (s.split(old).length !== 2) throw Error('SDK changed, patch does not apply');
else { writeFileSync(f, s.replace(old, now)); console.log('patched'); }
