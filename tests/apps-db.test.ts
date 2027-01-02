// Documents of apps kept in the database (migration 35): apart from the site's policies, hidden until shown, versions that never change.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { builtInApps } from '../lib/apps/index.ts';
import { fails, fixture, google, reader } from './support/database.ts';

const mellow = builtInApps.mellow, kinds = ['support', 'privacy', 'terms'] as const, locales = ['ko', 'en', 'ja'] as const;
const text = (line = 'TEST ONLY {{app.version}}') => ({ title: 'Synthetic', description: 'About', summary: ['One'], clauses: [{ id: 'one', title: 'One', body: [line] }] });
type Row = { id: string; kind: string; locale: string; state: string; version: number | null; revision: number; sha256: string; in_force: boolean };
type Page = { info: { version: string }; current: { version: number; content: { title: string } } | null; upcoming: { version: number } | null; chosen: { version: number; origin_url: string | null } | null; versions: { version: number; effective_on: string }[] } | null;

async function studio(app = true) {
  const f = await fixture(), staff = await f.operator();
  const day = async (shift = 0) => (await f.db.query<{ d: string }>(`select (private.seoul_day(now()) + $1::int)::text d`, [shift])).rows[0].d;
  const page = (kind = 'support', locale = 'ko', version: number | null = null) => f.one<Page>(null, `select public.app_page('mellow', $1, $2, $3)`, [kind, locale, version]);
  const info = (revision: number, values: object, slug = 'mellow') => f.one<number>(staff, `select public.studio_app_save($1, $2, $3)`, [slug, revision, JSON.stringify(values)]);
  const start = (kind: string = 'support', locale: string = 'ko', content: object | null = text(), from: string | null = null) => f.one<string>(staff, `select public.studio_app_document_start('mellow', $1, $2, $3, $4)`, [kind, locale, from, content && JSON.stringify(content)]);
  const get = (id: string) => f.one<Row>(staff, `select public.studio_app_document($1)`, [id]);
  const save = async (id: string, content: object, effective: string | null, notice = 'none', note: string | null = 'First', source: string | null = null) => f.one(staff, `select public.studio_app_document_save($1, $2, $3, $4, $5, $6, $7)`, [id, (await get(id)).revision, JSON.stringify(content), note, notice, effective, source]);
  const publish = async (id: string, at: string | null = null, confirmed = true) => f.one<{ state: string; version: number }>(staff, `select public.studio_app_document_publish($1, $2, $3, $4)`, [id, (await get(id)).revision, at, confirmed]);
  const show = (shown: boolean, confirmed = true) => f.one<boolean>(staff, `select public.studio_app_show('mellow', $1, $2)`, [shown, confirmed]);
  const rows = async () => (await f.one<{ documents: Row[] }[]>(staff, `select public.studio_apps()`))[0].documents;
  const together = async (documents: { document: string; sha256: string }[], effective: string, confirmed = true, at: string | null = null) => f.one<{ version: number }[]>(staff, `select public.studio_app_publish_together('mellow', $1, $2, $3, $4)`, [JSON.stringify(documents), effective, at, confirmed]);
  const all = async () => { for (const kind of kinds) for (const locale of locales) { const id = await start(kind, locale, mellow.documents[kind][locale]); await save(id, mellow.documents[kind][locale], null); } return (await rows()).filter((row) => row.state === 'draft').map((row) => ({ document: row.id, sha256: row.sha256, kind: row.kind, locale: row.locale })); };
  if (app) await info(0, mellow.info);
  return { ...f, staff, day, page, info, start, get, save, publish, show, rows, together, all };
}

/** Later, but still today in Seoul: a text cannot be in force before it is public, so an hour from now would be refused after 23:00. */
const soon = () => { const now = Date.now(), day = 86_400_000, seoul = 9 * 3600_000, midnight = (Math.floor((now + seoul) / day) + 1) * day - seoul; return new Date(now + Math.min(3600_000, (midnight - now) / 2)).toISOString(); };

test('APP-DB-01: nothing of an app is public until all nine texts are in force and it is shown; hiding closes all of them', async () => {
  const s = await studio();
  const documents = await s.all();
  assert.equal(await s.page(), null);
  await fails(s.show(true), 'CN_APP_INCOMPLETE');
  await s.together(documents.filter((row) => row.kind !== 'terms'), await s.day());
  assert.equal(await s.page(), null);
  await fails(s.show(true), 'CN_APP_INCOMPLETE');
  await s.together(documents.filter((row) => row.kind === 'terms'), await s.day());
  assert.equal(await s.page(), null);
  assert.deepEqual(await s.as(null, `select * from public.app_index()`), []);
  await fails(s.show(true, false), 'CN_POLICY_CONFIRM_REQUIRED');
  await s.show(true);
  assert.equal((await s.page('terms', 'ja'))?.current?.version, 1);
  assert.equal((await s.as(null, `select * from public.app_index()`)).length, 9);
  await s.show(false);
  assert.equal(await s.page(), null);
  await s.db.close();
});

test('APP-DB-02: drafts, schedules and hidden apps leak nothing; visitors and customers reach no Studio function or table', async () => {
  const s = await studio();
  await s.together(await s.all(), await s.day()); await s.show(true);
  const live = (await s.rows()).find((row) => row.kind === 'terms' && row.locale === 'ko')!;
  const id = await s.start('terms', 'ko', null, live.id);
  await s.save(id, text('SECRET DRAFT'), await s.day());
  const seen = async () => JSON.stringify([await s.page('terms'), await s.page('terms', 'ko', 2), await s.as(null, `select * from public.app_index()`), await s.as(null, `select * from public.policy_index()`)]);
  assert.doesNotMatch(await seen(), /SECRET/);
  await s.publish(id, soon());
  assert.doesNotMatch(await seen(), /SECRET/);
  const calls = [`select public.studio_apps()`, `select public.studio_app_document('${id}')`, `select public.studio_app_save('x', 0, '{}')`, `select public.studio_app_show('mellow', false, true)`, `select public.studio_app_document_start('mellow', 'terms', 'ko', null, '{}')`,
    `select public.studio_app_document_origin('mellow', 'terms', 'ko', '{}', '2026-01-01', 'https://a.test', 'x')`, `select public.studio_app_document_save('${id}', 2, '{}', null, 'none', null, null)`, `select public.studio_app_document_move('${id}', 2, 'draft')`,
    `select public.studio_app_document_publish('${id}', 2, null, true)`, `select public.studio_app_publish_together('mellow', '[]', '2027-01-01', null, true)`];
  for (const call of calls) { await fails(s.one(google(reader), call), 'CN_ADMIN_REQUIRED'); await fails(s.one(null, call), 'permission denied'); }
  for (const table of ['apps', 'app_changes', 'app_documents']) await fails(s.one(s.staff, `select count(*) from private.${table}`), 'permission denied');
  await s.db.close();
});

test('APP-DB-03: a text in force elsewhere before keeps its real day, is readable in the history, and is never the text in force here', async () => {
  const s = await studio();
  const origin = (locale: 'ko' | 'en' | 'ja', day = '2026-12-24', url = 'https://lunalism.github.io/Mellow/privacy/') => s.one<string>(s.staff, `select public.studio_app_document_origin('mellow', 'privacy', $1, $2, $3, $4, 'Published there')`, [locale, JSON.stringify(mellow.origins.privacy!.text[locale]), day, url]);
  await fails(origin('ko', await s.day(1)), 'CN_POLICY_INVALID');
  await fails(origin('ko', '2026-12-24', 'javascript:alert(1)'), 'CN_POLICY_INVALID');
  await fails(origin('ko', '2026-12-24', 'http://lunalism.github.io/'), 'CN_POLICY_INVALID');
  // The clock of the test may be before the real first day.
  const first = await s.day() < '2026-12-24' ? await s.day(-1) : '2026-12-24';
  for (const locale of locales) await origin(locale, first);
  await fails(origin('ko', first), 'CN_APP_ORIGIN_LATE');
  await fails(s.show(true), 'CN_APP_INCOMPLETE');
  const documents = await s.all();
  await s.together(documents, await s.day()); await s.show(true);
  const page = await s.page('privacy');
  assert.deepEqual(page!.versions.map((row) => [row.version, row.effective_on]), [[2, await s.day()], [1, first]]);
  assert.equal(page!.current?.version, 2);
  assert.equal((await s.page('privacy', 'en', 1))?.chosen?.origin_url, 'https://lunalism.github.io/Mellow/privacy/');
  await fails(s.db.query(`update private.app_documents set effective_on = current_date where version = 1`), 'CN_IMMUTABLE');
  await s.db.close();
});

test('APP-DB-04: publishing together is all or nothing: a changed text, a missing language, a doubled one or no confirmation stops everything', async () => {
  const s = await studio();
  const documents = await s.all(), today = await s.day(), none = async () => assert.equal((await s.rows()).filter((row) => row.version).length, 0);
  await fails(s.together(documents, today, false), 'CN_POLICY_CONFIRM_REQUIRED');
  await fails(s.together(documents.slice(1), today), 'CN_APP_SET_INCOMPLETE');
  await fails(s.together([documents[0], documents[0], documents[1]], today), 'CN_APP_SET_INCOMPLETE');
  await fails(s.together([0, 1, 2].map((n) => documents.find((row) => row.kind === kinds[n] && row.locale === locales[n])!), today), 'CN_APP_SET_INCOMPLETE');
  await fails(s.together(documents, await s.day(-1)), 'CN_POLICY_EFFECTIVE_INVALID');
  await s.save(documents[8].document, text('changed'), null);
  await fails(s.together(documents, today), 'CN_POLICY_STALE');
  await none();
  const again = (await s.rows()).filter((row) => row.kind === 'support').map((row) => ({ document: row.id, sha256: row.sha256 }));
  assert.equal((await s.together(again, today)).length, 3);
  await fails(s.db.query(`update private.app_documents set content = content where version = 1`), 'CN_IMMUTABLE');
  await fails(s.db.query(`delete from private.app_documents`), 'CN_IMMUTABLE');
  await fails(s.db.query(`delete from private.apps`), 'CN_IMMUTABLE');
  await s.db.close();
});

test('APP-DB-05: facts change every page without a new version, keep a history, and refuse unsafe values and an older window', async () => {
  const s = await studio();
  await s.together(await s.all(), await s.day()); await s.show(true);
  assert.equal(await s.info(1, { ...mellow.info, version: '1.0.1' }), 2);
  assert.equal((await s.page())!.info.version, '1.0.1');
  assert.equal((await s.page())!.current?.version, 1);
  await fails(s.info(1, { ...mellow.info, version: '1.1' }), 'CN_APP_STALE');
  for (const bad of [{ version: 'one' }, { email: 'x' }, { email: 'a@b.test](javascript:x)' }, { store_url: 'https://evil.test/app' }, { store_url: 'javascript:alert(1)' }, { icon: 'https://evil.test/a.png' }, { icon: '/a/../b' }, { languages: [] }, { languages: ['fr'] }, { extra: 'x' }, { platform: 'Android' }]) await fails(s.info(2, { ...mellow.info, ...bad }), 'CN_APP_INVALID');
  const changes = (await s.one<{ changes: { before: { version: string } | null; after: { version: string } }[] }[]>(s.staff, `select public.studio_apps()`))[0].changes;
  assert.deepEqual(changes.map((row) => [row.before?.version ?? null, row.after.version]), [['1.0', '1.0.1'], [null, '1.0']]);
  await fails(s.db.query(`delete from private.app_changes`), 'CN_IMMUTABLE');
  // Another app needs no code: it starts hidden, and its documents are its own.
  await s.info(0, { ...mellow.info, name: 'Second' }, 'second-app');
  assert.equal(await s.one(null, `select public.app_page('second-app', 'support', 'ko', null)`), null);
  await fails(s.info(0, mellow.info, 'Bad_Slug'), 'CN_APP_INVALID');
  await s.db.close();
});

test('APP-DB-06: the texts keep to their own inserts and blocks; the built-in ones pass; site policies know neither the inserts nor the documents', async () => {
  const s = await studio();
  const id = await s.start();
  for (const line of ['{{business.name}}', '{{support.phone}}', '{{app.secret}}', '[x](javascript:alert(1))', '']) await fails(s.save(id, text(line), null), 'CN_POLICY_INVALID');
  await fails(s.save(id, { ...text(), clauses: [{ id: 'a', title: 'A', body: [{ seller: 'identity' }] }] }, null), 'CN_POLICY_INVALID');
  await s.save(id, text('확인 중'), await s.day());
  await fails(s.publish(id), 'CN_POLICY_UNSETTLED');
  await fails(s.one(s.staff, `select public.studio_policy_start('support', 'ko', null, $1)`, [JSON.stringify(text('x'))]), 'CN_POLICY_INVALID');
  await fails(s.one(s.staff, `select public.studio_policy_start('privacy', 'ko', null, $1)`, [JSON.stringify(text())]), 'CN_POLICY_INVALID');
  assert.deepEqual((await s.one<unknown[]>(s.staff, `select public.studio_policies()`)), []);
  assert.equal(((await s.one<{ candidates: unknown[] }>(s.staff, `select public.studio_policy_release()`)).candidates).length, 12);
  await s.db.close();
});

test('APP-DB-07: a schedule opens by the clock and is part of what expires stored pages; an earlier text comes back as a new version', async () => {
  const s = await studio();
  await s.together(await s.all(), await s.day()); await s.show(true);
  const first = (await s.rows()).find((row) => row.kind === 'support' && row.locale === 'ko')!;
  const id = await s.start('support', 'ko', null, first.id);
  await s.save(id, text('Second'), await s.day(), 'none', 'Second');
  const at = soon();
  assert.equal((await s.publish(id, at)).state, 'scheduled');
  assert.equal(Date.parse((await s.one<{ next: string }>(null, `select public.content_schedule()`)).next), Date.parse(at));
  assert.equal((await s.page())!.current?.version, 1);
  await s.db.exec(`alter table private.app_documents disable trigger app_documents_guard; update private.app_documents set publish_at = now() - interval '1 second' where state = 'scheduled'; alter table private.app_documents enable trigger app_documents_guard`);
  assert.equal((await s.page())!.current?.version, 2);
  const back = await s.start('support', 'ko', null, first.id);
  await s.save(back, mellow.documents.support.ko, await s.day(), 'none', 'Back to version 1');
  await s.publish(back);
  const page = await s.page();
  assert.deepEqual([page!.current?.content.title, page!.versions.map((row) => row.version)], [mellow.documents.support.ko.title, [3, 2, 1]]);
  await s.db.close();
});
