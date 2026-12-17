// Moving a firm's shifts to another device, with no account: every key this device holds goes into a link.
// The keys sit after the "#", which browsers never send to any server, ours included.
import { saved } from './api';

type Pack = { v: 1; n: string; s: [string, string, string][]; r: [string, string, [string, string][]][] };

const b64 = (t: string) => btoa(String.fromCharCode(...new TextEncoder().encode(t))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (t: string) => new TextDecoder().decode(Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));

/** Every shift and team this device posted, as a link to open on the other device. */
export function moveLink(): { url: string; shifts: number; teams: number } {
  const p: Pack = { v: 1, n: saved.firmName(), s: [], r: [] };
  const inTeams = new Set<string>();
  for (const k of Object.keys(localStorage)) if (k.startsWith('hf.roster.')) {
    const id = k.slice('hf.roster.'.length), t = saved.roster(id); if (!t) continue;
    p.r.push([id, t.firmKey, t.slots.map(x => [x.shiftId, x.doorCode])]); t.slots.forEach(x => inTeams.add(x.shiftId));
  }
  for (const k of Object.keys(localStorage)) if (k.startsWith('hf.firm.')) {
    const id = k.slice('hf.firm.'.length), f = saved.firm(id);
    if (f?.firmKey && !inTeams.has(id)) p.s.push([id, f.firmKey, f.doorCode]);
  }
  return { url: `${location.origin}/firm/move#${b64(JSON.stringify(p))}`, shifts: p.s.length, teams: p.r.length };
}

/** Read a move link without saving anything yet. */
export function readMove(hash: string): Pack | null {
  try { const p = JSON.parse(unb64(hash.replace(/^#/, ''))); return p?.v === 1 && Array.isArray(p.s) && Array.isArray(p.r) ? p : null; } catch { return null; }
}

/** Save the shifts on this device. Shifts already here are kept as they are. */
export function saveMove(p: Pack): number {
  let added = 0;
  for (const [id, firmKey, doorCode] of p.s) if (!saved.firm(id)) { saved.setFirm(id, { firmKey, doorCode }); added++; }
  for (const [id, firmKey, slots] of p.r) {
    if (!saved.roster(id)) { saved.setRoster(id, { firmKey, slots: slots.map(([shiftId, doorCode]) => ({ shiftId, doorCode, inviteUrl: `${location.origin}/s/${shiftId}` })) }); added++; }
    for (const [shiftId, doorCode] of slots) if (!saved.firm(shiftId)) saved.setFirm(shiftId, { firmKey, doorCode });
  }
  if (p.n && !saved.firmName()) saved.setFirmName(p.n);
  return added;
}
