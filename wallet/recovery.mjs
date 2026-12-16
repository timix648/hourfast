// Recovery for a lost phone. One code, shown once, rebuilds everything a worker needs to collect pay that has not arrived yet:
// every payment secret is derived from the code (not random), and a small list of the worker's shifts is kept on our server,
// encrypted with a key only the code gives. The server stores it under a name made from the code, so it cannot read or link it.
// Money already received in the old channel is not covered: the full wallet backup is 2 to 13 MB, too big to send after every payment.
const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', enc = s => new TextEncoder().encode(s), subtle = globalThis.crypto.subtle;
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))), un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export function newCode() { const b = globalThis.crypto.getRandomValues(new Uint8Array(20)); let bits = 0n; for (const x of b) bits = bits << 8n | BigInt(x);
  let s = ''; for (let i = 31; i >= 0; i--) s += A[Number(bits >> BigInt(i * 5) & 31n)]; return s.match(/.{4}/g).join('-'); } // 160 bits, 8 groups of 4

export function parse(code) { const s = String(code).toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[I1]/g, 'L'); // forgive common misreads
  if (s.length !== 32 || [...s].some(c => !A.includes(c))) throw Error(s.length < 32 ? 'That recovery code is not complete. It has 8 groups of 4 letters and numbers.' : 'That recovery code does not look right. It has 8 groups of 4 letters and numbers.');
  let bits = 0n; for (const c of s) bits = bits << 5n | BigInt(A.indexOf(c)); return Uint8Array.from({ length: 20 }, (_, i) => Number(bits >> BigInt((19 - i) * 8) & 255n)); }

const cache = new Map();
async function keys(code) { const raw = parse(code), k = hex(raw); if (cache.has(k)) return cache.get(k);
  const base = await subtle.importKey('raw', raw, 'HKDF', false, ['deriveKey', 'deriveBits']), p = info => ({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: enc(info) });
  const r = { id: hex(await subtle.deriveBits(p('hourfast recovery id v1'), base, 256)),
    box: await subtle.deriveKey(p('hourfast recovery box v1'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']),
    mac: await subtle.deriveKey(p('hourfast payment secrets v1'), base, { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign']) };
  cache.set(k, r); return r; }

export const backupId = async code => (await keys(code)).id;
// The secret for item i of a shift. Same code, same shift, same secret, on any phone.
export const secret = async (code, shiftId, i) => hex(await subtle.sign('HMAC', (await keys(code)).mac, enc(shiftId + ':' + i)));
export async function seal(code, data) { const k = await keys(code), iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc(k.id) }, k.box, enc(JSON.stringify(data))); return { id: k.id, box: b64(iv) + '.' + b64(ct) }; }
export async function unseal(code, box) { const k = await keys(code), [iv, ct] = box.split('.').map(un64);
  try { return JSON.parse(new TextDecoder().decode(await subtle.decrypt({ name: 'AES-GCM', iv, additionalData: enc(k.id) }, k.box, ct))); } catch { throw Error('That recovery code does not open this backup.'); } }
