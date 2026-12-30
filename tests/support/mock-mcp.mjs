// TEST ONLY: migration 33 for the local mock, only for a test that asks for it (shop.mcp). The real rules are tested in mcp-db.test.ts.
const off = { enabled: false, products: false, prices: false, sale: false, policies: false, support: false };
const needs = { get_product_price: 'prices', get_sale_status: 'sale', get_purchase_info: 'sale', get_policy: 'policies', get_support_info: 'support' };
export const freshMcp = () => ({ settings: [], keys: [], days: [], refusals: [], policies: [], check: null, down: false });
const read = async (origin, name) => (await fetch(`${origin}/rest/v1/rpc/${name}`, { headers: { apikey: 'x' } })).json();

const works = (row) => !row.revoked_at && !(row.expires_at && new Date(row.expires_at) <= new Date());
async function answer(mcp, origin, tool, flags) {
  if (!flags.enabled || !flags[needs[tool] ?? 'products']) return { state: 'off' };
  const base = { state: 'ok', flags, at: new Date().toISOString(), languages: (await read(origin, 'storefront_locale_publication')).filter?.((row) => row.published).map((row) => row.locale) ?? [] };
  if (tool === 'get_policy') return { ...base, policy: { current: null, upcoming: null, chosen: null, versions: [] }, legal: { visible: false }, seller: await read(origin, 'seller_public') };
  if (tool === 'get_support_info') return { ...base, seller: await read(origin, 'seller_public'), assistant: null };
  const [controls, offers, listings, catalog] = await Promise.all(['sale_controls', 'external_sale', 'external_listings', 'catalog_sale'].map((name) => read(origin, name)));
  return { ...base, controls, offers, listings, catalog, hidden: [], check: mcp.check };
}
export async function handleMcpPublic({ mcp, origin, body, send, response }) {
  const { p_key, p_tool } = JSON.parse(body);
  if (mcp.down) return send(response, 503, { message: 'TEST ONLY outage' });
  const key = mcp.keys.find((row) => row.hash === p_key && works(row));
  if (!key) { mcp.refusals = [{ kind: 'denied', n: 1, last_at: new Date().toISOString() }]; return send(response, 200, { state: 'denied' }); }
  key.last_used_at = new Date().toISOString();
  const day = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10), row = mcp.days.find((item) => item.tool === p_tool);
  if (row) row.n += 1; else mcp.days.push({ day, tool: p_tool, n: 1 });
  return send(response, 200, p_tool === 'connect' ? { state: 'ok' } : await answer(mcp, origin, p_tool, mcp.settings[0]?.data ?? off));
}
export async function handleMcpStudio({ mcp, origin, name, body, operator, send, response, audit }) {
  const a = body ? JSON.parse(body) : {}, no = (message) => send(response, 400, { code: 'P0001', message }), at = new Date().toISOString();
  if (!operator) return no('CN_ADMIN_REQUIRED');
  if (name === 'studio_mcp') return send(response, 200, { ...mcp, keys: mcp.keys.map(({ hash, ...row }) => row) });
  if (name === 'studio_mcp_preview') return send(response, 200, await answer(mcp, origin, a.p_tool, a.p_as_on ? Object.fromEntries(Object.keys(off).map((flag) => [flag, true])) : mcp.settings[0]?.data ?? off));
  if (name === 'studio_mcp_save') {
    const old = mcp.settings[0], data = a.p_restore === null ? a.p_data : mcp.settings.find((row) => row.id === a.p_restore)?.data;
    if ((old?.id ?? 0) !== a.p_revision) return no('CN_MCP_STALE');
    if (!a.p_confirmed) return no('CN_MCP_CONFIRM');
    mcp.settings = [{ id: (old?.id ?? 0) + 1, data, note: a.p_note, restored_from: a.p_restore, at }, ...mcp.settings]; audit('mcp_settings_saved', {}); return send(response, 200, mcp.settings[0].id);
  }
  if (name === 'studio_mcp_key_add') {
    if (mcp.keys.filter(works).length >= 2) return no('CN_MCP_KEYS');
    mcp.keys = [{ id: mcp.keys.length + 1, hash: a.p_hash, label: a.p_label, at, last_used_at: null, revoked_at: null, expires_at: a.p_days ? new Date(Date.now() + a.p_days * 86_400_000).toISOString() : null }, ...mcp.keys]; audit('mcp_key_added', {}); return send(response, 200, mcp.keys[0].id);
  }
  if (name === 'studio_mcp_key_revoke') { const key = mcp.keys.find((row) => row.id === a.p_id); if (key) key.revoked_at ??= at; audit('mcp_key_revoked', {}); return send(response, 200, null); }
  if (name === 'studio_mcp_check_save') { mcp.check = { at, rows: a.p_rows }; audit('mcp_prices_checked', {}); return send(response, 200, 1); }
  return no('unknown');
}
