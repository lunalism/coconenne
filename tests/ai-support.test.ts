// The telephone assistant: its number apart from the main one, its switch, its notices (migration 32). Synthetic numbers only; no network.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { aiChanges, aiContact, aiMissing, aiStart, aiSupportFrom, aiTexts, parseAiSupport, publicAiSupport, type AiSupport } from '../lib/commerce/ai-support.ts';
import { internationalPhone, sellerFieldError, telHref } from '../lib/commerce/seller.ts';
import { aiCallsId, withAiCalls } from '../lib/policies/ai-calls.ts';
import { compareClauses, contentProblems, parseContent, policyTexts } from '../lib/policies/content.ts';
import { builtInPolicy, policyLocales, unsettled } from '../lib/policies/index.ts';
import { admin, fails, fixture, google, reader } from './support/database.ts';

const phone = '070-0000-0002', on: AiSupport = { ...aiStart, visible: true, phone };
const open = ({ visible: _, ...rest }: AiSupport) => rest;

test('AI-01: off, incomplete or unexpected details never become a contact', () => {
  assert.equal(aiStart.visible, false); assert.equal(aiStart.phone, null);
  assert.equal(aiContact(aiStart, 'ko'), null);
  assert.equal(aiContact({ ...on, visible: false }, 'ko'), null);
  assert.equal(publicAiSupport(null), null);
  assert.equal(publicAiSupport({ ...on, visible: false }), null, 'an answer that still carries the switch is not the public one');
  for (const bad of [{ phone: '010-0000-0001' }, { phone: null }, { phone: '070' }, { notice_ja: null }, { name_en: '' }, { notice_en: '<b>x</b>' }, { hours_ko: 'x'.repeat(101) }]) assert.equal(publicAiSupport({ ...open(on), ...bad }), null, JSON.stringify(bad));
  assert.deepEqual(['ko', 'en', 'ja'].map((code) => aiContact(publicAiSupport(open(on)), code as 'ko')?.label), ['AI 상담 코코', 'AI Assistant · COCO', 'AI電話サポート・ココ']);
});

test('AI-02: the starting notices say that an AI answers, that calls are recorded, what not to say, and email; no hours are claimed', () => {
  for (const [text, parts] of [[aiStart.notice_ko, [/AI 상담원/, /녹음/, /개인정보나 결제정보/, /이메일/]], [aiStart.notice_en, [/AI assistant/, /recorded/, /personal or payment/, /email/]], [aiStart.notice_ja, [/AI/, /録音/, /個人情報/, /メール/]]] as const) {
    for (const part of parts) assert.match(text!, part);
    assert.doesNotMatch(text!, /24|언제나|always|いつでも/);
  }
  assert.deepEqual([aiStart.hours_ko, aiStart.hours_en, aiStart.hours_ja], [null, null, null]);
  assert.doesNotMatch(readFileSync(join(import.meta.dirname, '../lib/commerce/ai-support.ts'), 'utf8'), /\d{3,4}-\d{3,4}-\d{4}/);
});

test('AI-03: the form formats the number, names what is missing, and says what changes', () => {
  const form = new Map<string, unknown>([['phone', '07000000002'], ...aiTexts.map((key) => [key, aiStart[key] ?? ''] as [string, unknown])]);
  const off = parseAiSupport(form);
  assert.equal(off.error, null); assert.equal(off.data.phone, phone); assert.equal(off.data.visible, false);
  assert.deepEqual(aiChanges(aiStart, off.data), [`AI 상담 전화번호: ${phone}`]);
  form.set('visible', 'on'); form.set('notice_ja', ' ');
  assert.match(parseAiSupport(form).error!, /일본어 안내 문구/);
  assert.deepEqual(aiMissing(parseAiSupport(form).data), ['일본어 안내 문구']);
  assert.match(parseAiSupport(new Map([['phone', '01000000001']])).error!, /휴대전화/);
  assert.equal(aiSupportFrom({ ...on, phone: undefined }), null);
});

test('AI-04: 050x and 070 are written as dialled in Korea in every language, and mobile numbers are refused', () => {
  assert.deepEqual(['0508-0000-0001', phone].map(internationalPhone), ['0508-0000-0001', phone]);
  assert.deepEqual(['0508-0000-0001', phone].map(telHref), ['tel:050800000001', 'tel:07000000002']);
  for (const value of ['010-0000-0001', '011-000-0001', '019-000-0001']) { assert.match(sellerFieldError('support_phone', value)!, /휴대전화/); assert.equal(telHref(value), null); }
});

const save = `select public.studio_ai_support_save($1, $2, $3, $4, $5)`, now = `select public.ai_support()`;
const json = (over: Record<string, unknown> = {}) => JSON.stringify({ ...on, ...over });

test('AI-DB-01: only the operator with the second factor saves; visitors get the number only while it is on', async () => {
  const f = await fixture();
  for (const caller of [null, google(reader), google(admin)]) {
    await assert.rejects(f.one(caller, save, [0, json(), null, null, true]));
    await assert.rejects(f.one(caller, `select public.studio_ai_support()`));
    await fails(f.as(caller, `select * from private.ai_support`), 'permission denied');
  }
  await fails(f.service(`select * from private.ai_support`), 'permission denied');
  assert.equal(await f.one(null, now), null);
  const boss = await f.operator();
  assert.equal(await f.one(boss, save, [0, json({ visible: false }), null, null, false]), 1);
  assert.equal(await f.one(null, now), null, 'saved but off: nothing leaves the database');
  await fails(f.one(boss, save, [1, json(), null, null, false]), 'CN_AI_CONFIRM');
  assert.equal(await f.one(boss, save, [1, json(), null, null, true]), 2);
  assert.deepEqual(await f.one(null, now), open(on));
  assert.deepEqual(aiContact(publicAiSupport(await f.one(null, now)), 'en')?.phone, phone);
  const audit = JSON.stringify((await f.db.query(`select detail from public.audit_events where kind = 'ai_support_saved'`)).rows);
  assert.ok(audit.includes('"visible"') && !audit.includes(phone), 'names of fields, never values');
  await f.db.close();
});

test('AI-DB-02: stale forms change nothing; earlier settings come back as a new row; the history stays', async () => {
  const f = await fixture(), boss = await f.operator();
  await f.one(boss, save, [0, json(), null, null, true]);
  await fails(f.one(boss, save, [0, json({ visible: false }), null, null, false]), 'CN_AI_STALE');
  assert.equal(await f.one(boss, save, [1, json({ visible: false }), null, null, false]), 2);
  await fails(f.one(boss, save, [2, null, null, 1, false]), 'CN_AI_CONFIRM');
  assert.equal(await f.one(boss, save, [2, null, null, 1, true]), 3);
  assert.deepEqual(await f.one(null, now), open(on));
  assert.equal(await f.one(boss, save, [3, json(), null, null, true]), 3, 'the same again is no change');
  for (const sql of [`update private.ai_support set note = 'x'`, `delete from private.ai_support`]) await fails(f.db.query(sql), 'CN_AI_HISTORY');
  await f.db.close();
});

test('AI-DB-03: wrong details, a mobile number and the main number are refused; the main number stays its own field', async () => {
  const f = await fixture(), boss = await f.operator();
  for (const bad of [{ phone: '010-0000-0001' }, { phone: '070-0000-0000' }, { phone: null }, { notice_ko: null }, { name_ja: '' }, { notice_en: '<x>' }, { hours_ko: 'x'.repeat(101) }, { visible: 'on' }, { extra: 1 }]) await fails(f.one(boss, save, [0, json(bad), null, null, true]), 'CN_AI_INVALID');
  await fails(f.one(boss, save, [0, null, null, 9, true]), 'CN_AI_INVALID');
  const seller = { business_name: null, representative: null, business_number: null, address: null, mail_order_number: null, registration_authority: null, support_phone: '0508-0000-0001', support_email: null, support_hours: null, confirmation_timing: null };
  await f.one(boss, `select public.studio_seller_settings_save($1, 0)`, [JSON.stringify(seller)]);
  await fails(f.one(boss, save, [0, json({ phone: seller.support_phone }), null, null, true]), 'CN_AI_SAME');
  await fails(f.one(boss, `select public.studio_seller_settings_save($1, 1)`, [JSON.stringify({ ...seller, support_phone: '010-0000-0001' })]), 'CN_SELLER_INVALID');
  await f.one(boss, save, [0, json({ visible: false }), null, null, false]);
  const shown = JSON.stringify(await f.one(null, `select public.seller_public()`));
  assert.ok(shown.includes(seller.support_phone) && !shown.includes(phone));
  await f.db.close();
});

test('AI-05: the privacy clause fits every language, says what is not settled, and so cannot be published yet', () => {
  for (const locale of policyLocales) {
    const base = builtInPolicy('privacy', 'external').text[locale]!, text = withAiCalls(base, locale);
    assert.deepEqual(contentProblems(text), []); assert.deepEqual(parseContent(JSON.parse(JSON.stringify(text))), text);
    assert.equal(text.clauses.length, base.clauses.length + 1); assert.equal(withAiCalls(text, locale), text);
    assert.ok(policyTexts(text).some((line) => unsettled.test(line))); assert.ok(!policyTexts(base).some((line) => unsettled.test(line)), 'the text for the move stays publishable');
    assert.ok(!base.clauses.some(({ id }) => id === aiCallsId));
  }
  const ko = withAiCalls(builtInPolicy('privacy', 'external').text.ko, 'ko');
  for (const locale of ['en', 'ja'] as const) assert.deepEqual(compareClauses(ko, withAiCalls(builtInPolicy('privacy', 'external').text[locale]!, locale)).filter(({ issue }) => issue), []);
});
