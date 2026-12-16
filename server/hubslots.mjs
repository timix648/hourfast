// The hub (Fiber's hosted LSP) keeps a runtime for every wallet that has connected since it started, up to
// max_active_tenants (64). A phone that closes without saying goodbye keeps its slot, so a busy day can fill them
// all and then no new worker can open a wallet. Any request from a wallet restarts its runtime by itself, and the hub
// refuses to evict a wallet with pay still on its way, so freeing idle slots is safe. We free wallets that never got a
// channel (abandoned setups, after 30 minutes) and wallets older than a day; a returning worker just reconnects.
import { rpc } from './nodes.mjs';
const H = 3600000;
export async function freeHubSlots({ minActive = 40, now = Date.now() } = {}) {
  const st = await rpc('T', 'lsp_get_status', {}), active = Number(st.active_tenants);
  if (active < minActive) return { active, freed: 0 };
  const list = await rpc('T', 'lsp_list_tenants', {}), tenants = list.tenants || list;
  let freed = 0;
  for (const t of tenants) {
    if (t.runtime_status !== 'active') continue;
    const age = now - Number(t.created_at);
    if (!((t.channels.length === 0 && age > H / 2) || age > 24 * H)) continue;
    try { await rpc('T', 'lsp_evict_tenant', { tenant_id: t.tenant_id }); freed++; } catch { /* busy or has pay on its way: leave it */ }
  }
  return { active, freed };
}
if (import.meta.main) console.log(await freeHubSlots({ minActive: Number(process.argv[2] ?? 40) }));
