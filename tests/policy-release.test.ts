// The twelve policies published together (migration 29): all or none, exactly the approved words, and back again.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { policyLocales, policySlugs } from '../lib/policies/types.ts';
import { fails, fixture, google, reader } from './support/database.ts';

const slots = policySlugs.flatMap((slug) => policyLocales.map((locale) => ({ slug, locale })));
const text = (title: string) => ({ title, description: 'About', summary: ['One'], clauses: [{ id: 'purpose', title: 'Purpose', body: ['TEST ONLY text'] }] });
const seller = { business_name: 'Synthetic', representative: 'Synthetic Person', business_number: '000-00-00000', address: 'TEST ONLY', support_email: 'help@example.test', privacy_officer: 'Synthetic Person', privacy_email: 'help@example.test' };
const lacking = ['support_phone', 'mail_order_number', 'business_name_en', 'representative_en', 'address_en'];
type Doc = { slug: string; locale: string; document: string; sha256: string; version?: number; changed?: boolean };
type State = { approved: { id: string; documents: Doc[] } | null; candidates: (Doc & { revision: number })[]; missing: { required: string[]; acceptable: string[] }; history: { id: string; documents: Doc[] }[] };

async function studio(details: Record<string, string | null> = seller) {
  const f = await fixture(), staff = await f.operator();
  const call = <T,>(sql: string, params: unknown[] = []) => f.one<T>(staff, sql, params);
  if (Object.keys(details).length) await f.db.query(`insert into private.seller_settings (${Object.keys(details).join()}) values (${Object.keys(details).map((_, n) => `$${n + 1}`).join()})
    on conflict (id) do update set ${Object.keys(details).map((key) => `${key} = excluded.${key}`).join()}`, Object.values(details));
  const today = (await f.db.query<{ d: string }>(`select private.seoul_day(now())::text d`)).rows[0].d;
  const write = async (mark: string, note: string | null = 'First version') => { for (const { slug, locale } of slots) {
    const id = await call<string>(`select public.studio_policy_start($1, $2, null, $3)`, [slug, locale, JSON.stringify(text(`${mark} ${slug} ${locale}`))]);
    await call(`select public.studio_policy_save($1, 1, $2, $3, 'none', null, null)`, [id, JSON.stringify(text(`${mark} ${slug} ${locale}`)), note]);
  } };
  const state = () => call<State>(`select public.studio_policy_release()`);
  const approve = async (docs?: Pick<Doc, 'document' | 'sha256'>[]) => call<string>(`select public.studio_policy_release_approve($1)`, [JSON.stringify(docs ?? (await state()).candidates.map(({ document, sha256 }) => ({ document, sha256 })))]);
  const publish = (id: string, day = today, accepted = lacking, confirmed = true) => call(`select public.studio_policy_release_publish($1, $2, $3, $4)`, [id, day, accepted, confirmed]);
  const restore = (id: string, note = 'Back') => call<{ copies: number }>(`select public.studio_policy_release_restore($1, $2, $3, true)`, [id, note, lacking]);
  const visible = async () => Object.fromEntries((await f.as<{ slug: string; locale: string; title: string }>(null, `select * from public.policy_index()`)).map((row) => [`${row.slug}:${row.locale}`, row.title]));
  return { ...f, staff, call, today, write, state, approve, publish, restore, visible };
}

test('RELEASE-DB-01: twelve approved texts become public in one step with one day; a visitor can read each', async () => {
  const s = await studio();
  await s.write('One', null);
  const id = await s.approve(); // a first version gets its note by itself
  assert.deepEqual(await s.visible(), {});
  await fails(s.publish(id, s.today, lacking, false), 'CN_POLICY_CONFIRM_REQUIRED');
  await fails(s.publish(id, '2020-01-01'), 'CN_POLICY_EFFECTIVE_INVALID');
  await s.publish(id);
  const shown = await s.visible();
  assert.equal(Object.keys(shown).length, 12);
  for (const { slug, locale } of slots) assert.equal(shown[`${slug}:${locale}`], `One ${slug} ${locale}`);
  assert.equal((await s.db.query<{ n: number }>(`select count(distinct (effective_on, publish_at))::int n from private.policy_documents`)).rows[0].n, 1);
  await fails(s.publish(id), 'CN_POLICY_RELEASE_STATE');
  await fails(s.db.query(`update private.policy_releases set effective_on = '2030-01-01'`), 'CN_IMMUTABLE');
  await fails(s.db.query(`delete from private.policy_releases`), 'CN_IMMUTABLE');
  const [event] = (await s.db.query<{ detail: { accepted_missing: string[] } }>(`select detail from public.audit_events where kind = 'policy_release_published'`)).rows;
  assert.deepEqual(event.detail.accepted_missing, lacking);
  await s.db.close();
});

test('RELEASE-DB-02: one changed, missing, unfinished or refused text keeps all twelve as they were', async () => {
  const s = await studio();
  await s.write('One');
  const before = await s.state(), docs = before.candidates.map(({ document, sha256 }) => ({ document, sha256 }));
  await fails(s.approve(docs.slice(1)), 'CN_POLICY_RELEASE_INCOMPLETE');
  await fails(s.approve([docs[0], ...docs.slice(0, 11)]), 'CN_POLICY_RELEASE_INCOMPLETE');
  await fails(s.approve([{ ...docs[0], sha256: '0'.repeat(64) }, ...docs.slice(1)]), 'CN_POLICY_STALE');
  const last = before.candidates[11], save = (title: string) => s.call(`select public.studio_policy_save($1, (select 1 + 1) + $3, $2, 'First version', 'none', null, null)`, [last.document, JSON.stringify(text(title)), saves++]);
  let saves = 0;
  await save('공개 시각은 확인 중');
  await fails(s.approve(), 'CN_POLICY_UNSETTLED');
  await save('One license ja');
  const id = await s.approve();
  await save('One word differs');
  assert.deepEqual((await s.state()).approved!.documents.filter((doc) => doc.changed).map((doc) => `${doc.slug}:${doc.locale}`), ['license:ja']);
  await fails(s.publish(id), 'CN_POLICY_RELEASE_CHANGED'); // the twelfth is refused after eleven were done
  assert.deepEqual(await s.visible(), {});
  assert.equal((await s.db.query<{ n: number }>(`select count(*)::int n from private.policy_documents where version is not null`)).rows[0].n, 0);
  assert.equal((await s.db.query<{ n: number }>(`select count(*)::int n from public.audit_events where kind = 'policy_published'`)).rows[0].n, 0);
  const again = await s.approve();
  await fails(s.publish(id), 'CN_POLICY_RELEASE_STATE'); // approving again replaced the first approval
  await s.publish(again);
  assert.equal(Object.keys(await s.visible()).length, 12);
  await s.db.close();
});

test('RELEASE-DB-03: required business details stop it; the others only pass when each is named', async () => {
  const s = await studio({ ...seller, support_email: null });
  await s.write('One');
  const id = await s.approve();
  assert.deepEqual((await s.state()).missing, { required: ['support_email'], acceptable: lacking });
  await fails(s.publish(id), 'CN_POLICY_RELEASE_SELLER');
  await s.db.query(`update private.seller_settings set support_email = 'help@example.test'`);
  await fails(s.publish(id, s.today, ['support_phone']), 'CN_POLICY_RELEASE_ACCEPT');
  await fails(s.publish(id, s.today, []), 'CN_POLICY_RELEASE_ACCEPT');
  await s.publish(id);
  await s.db.close();
});

test('RELEASE-DB-04: going back publishes the earlier texts as new versions, all or none; only an operator can', async () => {
  const s = await studio();
  await s.write('One');
  const first = await s.approve();
  await s.publish(first);
  await fails(s.restore(first), 'CN_POLICY_RELEASE_SAME');
  await s.write('Two', null);
  await fails(s.approve(), 'CN_POLICY_NOTE_REQUIRED');
  await s.db.query(`update private.policy_documents set change_note = 'Second' where state = 'draft'`);
  await s.publish(await s.approve());
  assert.equal((await s.visible())['refund:ja'], 'Two refund ja');
  const blocking = await s.call<string>(`select public.studio_policy_start('license', 'ja', null, $1)`, [JSON.stringify(text('Three'))]);
  await fails(s.restore(first), 'CN_POLICY_OPEN'); // the last one is being written: nothing goes back
  assert.equal((await s.visible())['terms:ko'], 'Two terms ko');
  await s.call(`select public.studio_policy_move($1, 1, 'archived')`, [blocking]);
  await fails(s.restore(first, ' '), 'CN_POLICY_NOTE_REQUIRED');
  assert.equal((await s.restore(first)).copies, 12);
  const shown = await s.visible();
  for (const { slug, locale } of slots) assert.equal(shown[`${slug}:${locale}`], `One ${slug} ${locale}`);
  assert.deepEqual((await s.state()).history[0].documents.map((doc) => doc.version), Array(12).fill(3));
  for (const sql of [`select public.studio_policy_release()`, `select public.studio_policy_release_approve('[]')`, `select public.studio_policy_release_withdraw('${first}')`,
    `select public.studio_policy_release_publish('${first}', current_date, '{}', true)`, `select public.studio_policy_release_restore('${first}', 'x', '{}', true)`]) {
    await fails(s.as(null, sql), 'permission denied');
    await fails(s.as(google(reader), sql), 'CN_ADMIN_REQUIRED');
  }
  await s.db.close();
});
