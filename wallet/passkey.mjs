// Unlock the wallet with the phone's own lock (fingerprint, face or PIN) instead of a password kept beside the keys.
// Uses the WebAuthn PRF extension: the authenticator turns a fixed salt into a secret that never leaves the device
// unless the person unlocks it. Wallets made before this, or browsers without PRF, keep the older device password.
const K = 'hourfast.passkey', SALT = new TextEncoder().encode('hourfast wallet unlock v1');
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''), b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))), un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const supported = async () => !!window.PublicKeyCredential && !!(await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable?.().catch(() => false));
export const inUse = () => !!localStorage.getItem(K);
async function read(id) {
  const c = await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), allowCredentials: [{ type: 'public-key', id: un64(id) }], userVerification: 'required', extensions: { prf: { eval: { first: SALT } } } } });
  const out = c.getClientExtensionResults().prf?.results?.first; if (!out) throw Error('This phone cannot unlock the wallet with its lock.'); return hex(out);
}
export async function unlock(reason) {
  const id = localStorage.getItem(K); if (id) return read(id);
  if (reason !== 'create') throw Error('No phone lock is set up for this wallet.');
  const c = await navigator.credentials.create({ publicKey: { rp: { name: 'Hourfast' }, user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'Hourfast worker', displayName: 'Hourfast worker' }, challenge: crypto.getRandomValues(new Uint8Array(32)),
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { userVerification: 'required', residentKey: 'preferred' }, extensions: { prf: { eval: { first: SALT } } } } });
  const r = c.getClientExtensionResults().prf; if (!r?.enabled) throw Object.assign(Error('no prf'), { fallback: true });
  localStorage.setItem(K, b64(c.rawId)); return r.results?.first ? hex(r.results.first) : read(b64(c.rawId));
}
