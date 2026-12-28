// TEST ONLY: the content functions of migration 25 for the local mock. The real rules are tested in content-db.test.ts.
import { randomUUID } from 'node:crypto';

export const freshContent = () => ({ items: [], versions: [], media: [], objects: {} });
const due = (row) => row.state === 'published' || (row.state === 'scheduled' && Date.parse(row.publish_at) <= Date.now());
const mine = (c, kind, key) => c.versions.filter((row) => row.kind === kind && row.key === key);
const currentOf = (c, kind, key) => mine(c, kind, key).filter(due).sort((a, b) => b.publish_at.localeCompare(a.publish_at) || b.version - a.version)[0] ?? null;
const openOf = (c, kind, key) => mine(c, kind, key).find((row) => row.state === 'draft' || (row.state === 'scheduled' && !due(row))) ?? null;
const usedBy = (c, id, publicOnly) => c.versions.filter((row) => JSON.stringify(row.content).includes(id) && (currentOf(c, row.kind, row.key) === row ? !publicOnly || (c.items.find((i) => i.kind === row.kind && i.key === row.key)?.shown ?? 'shown') === 'shown' : !publicOnly && openOf(c, row.kind, row.key) === row));
const row = (version) => { if (!version) return null; const { content: _content, ...rest } = version; return { ...rest, updated_name: 'Operator' }; };

export function handleContentPublic({ content: c, path, query, body, send, response }) {
  const name = path.replace('/rest/v1/rpc/', ''), args = body ? JSON.parse(body) : Object.fromEntries(query);
  if (name === 'content_public') {
    send(response, 200, c.items.filter((item) => item.kind === args.p_kind).flatMap((item) => {
      if (item.shown !== 'shown') return item.builtin ? [{ key: item.key, shown: false }] : [];
      const now = currentOf(c, item.kind, item.key);
      if (!now && !item.builtin) return [];
      const { checked: _checked, ...content } = now?.content ?? {};
      return [{ key: item.key, shown: true, version: now?.version ?? null, published_at: now?.publish_at ?? null, content: now ? content : null, sort: item.sort, on_home: item.on_home, on_list: item.on_list }];
    }).sort((a, b) => (a.sort ?? 1e9) - (b.sort ?? 1e9) || a.key.localeCompare(b.key))); return true;
  }
  if (name === 'content_schedule') {
    const times = c.versions.filter((v) => v.publish_at && v.state !== 'draft' && v.state !== 'discarded').map((v) => v.publish_at).sort(), now = new Date().toISOString();
    send(response, 200, { last: times.filter((at) => at <= now).at(-1) ?? null, next: times.find((at) => at > now) ?? null }); return true;
  }
  if (name === 'media_public') {
    const ids = String(args.p_ids ?? '').split(',');
    send(response, 200, c.media.filter((m) => ids.includes(m.id) && usedBy(c, m.id, true).length).map(({ paths, name: _name, ...m }) => ({ ...m, sizes: Object.keys(paths).filter((size) => size !== 'original').map(Number).sort((a, b) => a - b) }))); return true;
  }
  if (name === 'media_object') { const m = c.media.find((item) => item.id === args.p_id); send(response, 200, m ? { mime: m.mime, paths: m.paths, public: usedBy(c, m.id, true).length > 0 } : null); return true; }
  return false;
}

export function handleContentStudio({ content: c, session, operator, path, body, send, response, audit }) {
  const name = path.replace('/rest/v1/rpc/', ''), args = body ? JSON.parse(body) : {}, now = new Date().toISOString();
  if (!/^studio_(content|media)/.test(name)) return false;
  const no = (message) => { send(response, 400, { code: 'P0001', message }); return true; }, yes = (data) => { send(response, 200, data); return true; };
  if (!operator) return no('CN_ADMIN_REQUIRED');
  const itemOf = (kind, key, builtin) => { let item = c.items.find((i) => i.kind === kind && i.key === key); if (!item) { item = { kind, key, builtin: !!builtin, shown: 'shown', sort: null, on_home: false, on_list: true, revision: 1, updated_at: now }; c.items.push(item); } return item; };
  const add = (kind, key, content) => { const version = { id: randomUUID(), kind, key, version: null, state: 'draft', note: null, publish_at: null, based_on: null, revision: 1, created_at: now, updated_at: now, content }; c.versions.push(version); return version; };
  const publish = (version, at) => Object.assign(version, { state: at ? 'scheduled' : 'published', publish_at: at ? new Date(at).toISOString() : new Date().toISOString(), version: Math.max(0, ...mine(c, version.kind, version.key).map((v) => v.version ?? 0)) + 1, revision: version.revision + 1 });
  switch (name) {
    case 'studio_content': return yes(c.items.filter((i) => i.kind === args.p_kind).map((i) => { const live = currentOf(c, i.kind, i.key), open = openOf(c, i.kind, i.key); return { ...i, current: row(live), content: live?.content ?? null, open: row(open), open_content: open?.content ?? null }; }));
    case 'studio_content_history': return yes(mine(c, args.p_kind, args.p_key).slice().reverse().map((v) => ({ ...row(v), content: v.content })));
    case 'studio_content_start': {
      itemOf(args.p_kind, args.p_key, args.p_builtin);
      if (openOf(c, args.p_kind, args.p_key)) return no('CN_CONTENT_OPEN');
      const from = args.p_from && c.versions.find((v) => v.id === args.p_from);
      audit(session.user.id, 'content_started', { kind: args.p_kind, key: args.p_key });
      return yes(row(add(args.p_kind, args.p_key, from ? from.content : args.p_content)));
    }
    case 'studio_content_save': case 'studio_content_move': case 'studio_content_publish': {
      const version = c.versions.find((v) => v.id === args.p_id);
      if (!version) return no('CN_CONTENT_NOT_FOUND');
      if (version.revision !== args.p_revision) return no('CN_CONTENT_STALE');
      if (name.endsWith('save')) Object.assign(version, { content: args.p_content, note: args.p_note || null, revision: version.revision + 1, updated_at: now });
      else if (name.endsWith('move')) Object.assign(version, { state: args.p_to, publish_at: null, version: null, revision: version.revision + 1 });
      else { publish(version, args.p_at); audit(session.user.id, args.p_at ? 'content_scheduled' : 'content_published', { kind: version.kind, key: version.key }); }
      return yes(row(version));
    }
    case 'studio_content_bulk': {
      if (args.p_rows.length !== args.p_expected) return no('CN_CONTENT_INVALID');
      if (args.p_rows.some((r) => openOf(c, args.p_kind, r.key))) return no('CN_CONTENT_OPEN');
      if (args.p_rows.some((r) => (currentOf(c, args.p_kind, r.key)?.version ?? 0) !== r.base)) return no('CN_CONTENT_STALE');
      for (const r of args.p_rows) { itemOf(args.p_kind, r.key, r.builtin); publish(add(args.p_kind, r.key, r.content), null); }
      return yes(args.p_rows.length);
    }
    case 'studio_content_show': {
      const known = c.items.some((i) => i.kind === args.p_kind && i.key === args.p_key), item = itemOf(args.p_kind, args.p_key, args.p_builtin);
      if (known && item.revision !== args.p_revision) return no('CN_CONTENT_STALE');
      Object.assign(item, { shown: args.p_shown, revision: item.revision + 1 }); return yes(item);
    }
    case 'studio_content_arrange': {
      args.p_rows.forEach((r, n) => { const item = itemOf('project', r.key, r.builtin); Object.assign(item, { sort: (n + 1) * 10, on_home: r.on_home, on_list: r.on_list, revision: item.revision + 1 }); });
      return yes(args.p_rows.length);
    }
    case 'studio_media': return yes(c.media.map((m) => ({ ...m, used: usedBy(c, m.id, false).map((v) => ({ kind: v.kind, key: v.key, state: v.state === 'draft' ? 'draft' : due(v) ? 'public' : 'scheduled' })) })).reverse());
    case 'studio_media_add': { const m = { id: args.p_id, kind: args.p_kind, name: args.p_name, mime: args.p_mime, bytes: args.p_bytes, width: args.p_width, height: args.p_height, paths: args.p_paths, alt: args.p_alt, archived: false, created_at: now }; c.media.push(m); return yes(m); }
    case 'studio_media_change': { const m = c.media.find((item) => item.id === args.p_id); if (!m) return no('CN_MEDIA_INVALID'); if (args.p_archived && usedBy(c, m.id, false).length) return no('CN_MEDIA_USED'); return yes(Object.assign(m, { name: args.p_name, alt: args.p_alt, archived: args.p_archived })); }
  }
  return false;
}

/** The private bucket content-media: addresses for one upload and for reading, with byte ranges. */
export async function handleContentStorage({ content: c, path, request, raw, send, response }) {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'PUT, GET, OPTIONS' };
  const up = /^\/storage\/v1\/object\/upload\/sign\/content-media\/(.+)$/.exec(path), get = /^\/storage\/v1\/object\/sign\/content-media\/(.+)$/.exec(path);
  if (!up && !get) return false;
  if (request.method === 'OPTIONS') { response.writeHead(204, cors); response.end(); return true; }
  if (up && request.method === 'POST') { send(response, 200, { url: `/object/upload/sign/content-media/${up[1]}?token=test` }); return true; }
  if (up && request.method === 'PUT') { c.objects[up[1]] = { body: raw(), type: request.headers['content-type'] }; response.writeHead(200, { ...cors, 'Content-Type': 'application/json' }); response.end('{"Key":"ok"}'); return true; }
  const file = c.objects[get[1]];
  if (!file) { send(response, 400, { message: 'Object not found' }); return true; }
  if (request.method === 'POST') { send(response, 200, { signedURL: `/object/sign/content-media/${get[1]}?token=test` }); return true; }
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? ''), from = range ? Number(range[1]) : 0, to = range?.[2] ? Math.min(Number(range[2]), file.body.length - 1) : file.body.length - 1, piece = file.body.subarray(from, to + 1);
  response.writeHead(range ? 206 : 200, { 'Content-Type': file.type, 'Content-Length': piece.length, ...(range ? { 'Content-Range': `bytes ${from}-${to}/${file.body.length}` } : {}) }); response.end(piece); return true;
}
