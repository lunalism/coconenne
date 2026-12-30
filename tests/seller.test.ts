// Seller and support details (migration 9): normalization, validation, the public filter and safe links.
// Synthetic values only (TEST ONLY; not a real business, person, number or address).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  changedSeller, emptySeller, formatBusinessNumber, formatPhone, hasAnySeller, mailtoHref, missingSeller, normalizeSellerField,
  firstSellerKeys, internationalPhone, joinLanguages, languageParts, parseSeller, publicSeller, sellerFor, sellerHistory, sellerFieldError, sellerFormInput, sellerKeys, telHref,
} from '../lib/commerce/seller.ts';
import { safeStudioPath, settingsNavFor, studioSellerPath } from '../lib/admin/paths.ts';

const SELLER = {
  business_name: '합성상점 코코', representative: '합성 대표자', business_number: '000-00-00001', address: '합성시 예시구 테스트로 1',
  mail_order_number: '제0000-합성-00001호', registration_authority: '합성구청', support_phone: '02-000-0001',
  support_email: 'help@example.test', support_hours: null, confirmation_timing: null,
  business_name_en: null, representative_en: null, address_en: null, closed_days: null, privacy_officer: null, privacy_email: null, privacy_phone: null,
  business_name_ja: null, representative_ja: null, address_ja: null,
};

test('SELLER-UNIT-01: numbers are formatted to the canonical Korean forms; anything else is left for validation to refuse', () => {
  assert.equal(formatBusinessNumber('0000000001'), '000-00-00001');
  assert.equal(formatBusinessNumber('000 00 00001'), '000-00-00001');
  assert.equal(formatBusinessNumber('000-00-00001'), '000-00-00001');
  assert.equal(formatBusinessNumber('000000001'), '000000001'); // 9 digits: unchanged, then refused
  assert.equal(formatBusinessNumber('000-00-0000a'), '000-00-0000a');
  for (const [input, output] of [
    ['020000000', '02-000-0000'], ['0200000000', '02-0000-0000'], ['01000000000', '010-0000-0000'], ['0310000000', '031-000-0000'],
    ['15000000', '1500-0000'], ['02 000 0000', '02-000-0000'], ['02.000.0000', '02-000-0000'], ['010--0000--0000', '010-0000-0000'],
  ]) assert.equal(formatPhone(input), output, input);
  assert.equal(formatPhone('+82 2 000 0000'), '+82 2 000 0000');
  assert.equal(normalizeSellerField('business_name', '  합성   상점\n코코 '), '합성 상점 코코');
  assert.equal(normalizeSellerField('support_hours', '   '), null);
  assert.equal(normalizeSellerField('address', 42), null);
});

test('SELLER-UNIT-02: validation matches the SQL rules (lengths, Korean formats, email, controls and invisible characters)', () => {
  for (const key of sellerKeys) assert.equal(sellerFieldError(key, null), null, `${key} may be unset`);
  for (const [key, value] of Object.entries(SELLER)) assert.equal(sellerFieldError(key as keyof typeof SELLER, value), null, key);
  for (const [key, value] of [
    ['business_number', '000-00-0000'], ['support_phone', '+82-2-000-0000'], ['support_phone', '02-000-000'], ['support_phone', '02-000-0000'], ['support_phone', '010-0000-0000'], ['privacy_phone', '1500-0000'],
    ['business_name_en', '코코'], ['privacy_email', 'privacy@'], ['support_phone', 'tel:020000000'],
    ['support_email', 'help@'], ['support_email', 'a b@example.test'], ['support_email', 'help@example.test?cc=x@example.test'],
    ['support_email', 'javascript:alert(1)'], ['support_email', 'help@example.t'], ['mail_order_number', '제호'], ['mail_order_number', '<b>1</b>'],
    ['business_name', 'a‮b'], ['business_name', 'a​b'], ['business_name', 'x'.repeat(101)], ['address', 'x'.repeat(201)],
    ['representative', 'x'.repeat(61)], ['registration_authority', 'x'.repeat(61)], ['confirmation_timing', 'x'.repeat(201)],
  ] as const) assert.notEqual(sellerFieldError(key, value), null, `${key} ${value}`);
  // Lengths count characters, not UTF-16 units or bytes.
  assert.equal(sellerFieldError('business_name', '가'.repeat(100)), null);
  assert.equal(sellerFieldError('business_name', '𠀀'.repeat(100)), null);
  for (const value of ['0508-0000-0001', '031-000-0001', '1500-0001', '02-0000-0001', '070-0000-0001', '0505-000-0001']) assert.equal(sellerFieldError('support_phone', value), null, value);
  assert.equal(sellerFieldError('support_email', 'help+orders@mail.example.co.kr'), null);
  assert.equal(sellerFieldError('mail_order_number', '2026-합성테스트-0001'), null);
});

test('SELLER-UNIT-03: a form parses to every field; empty stays unset; errors are per field and nothing is invented', () => {
  const form = new FormData();
  form.set('business_name', ' 합성상점 코코 ');
  form.set('business_number', '0000000001');
  form.set('support_phone', '020000001');
  form.set('support_email', 'not-an-email');
  form.set('unknown', 'ignored');
  const input = sellerFormInput(form);
  assert.deepEqual(Object.keys(input), [...sellerKeys]);
  const parsed = parseSeller(input);
  assert.equal(parsed.ok, false);
  assert.deepEqual(Object.keys(parsed.ok ? {} : parsed.errors), ['support_email']);
  assert.equal(parsed.values.business_name, '합성상점 코코');
  assert.equal(parsed.values.business_number, '000-00-00001');
  assert.equal(parsed.values.support_phone, '02-000-0001');
  assert.equal(parsed.values.support_hours, null);
  assert.equal(parsed.values.confirmation_timing, null);
  const ok = parseSeller(SELLER);
  assert.deepEqual(ok, { ok: true, values: SELLER });
  assert.deepEqual(missingSeller(emptySeller()), firstSellerKeys.filter((key) => key !== 'support_hours' && key !== 'confirmation_timing'));
  assert.deepEqual(missingSeller(SELLER), []);
  assert.equal(hasAnySeller(emptySeller()), false);
  assert.deepEqual(changedSeller(SELLER, { ...SELLER, support_email: 'other@example.test' }), ['support_email']);
});

test('SELLER-UNIT-04: the public filter keeps known, valid display fields only; links are mailto/tel from validated values', () => {
  const row = { ...SELLER, revision: 7, updated_by: '00000000-0000-4000-8000-000000000001', support_email: 'javascript:alert(1)', business_name: ' padded ' };
  const values = publicSeller(row);
  assert.deepEqual(Object.keys(values), [...sellerKeys]);
  assert.equal(values.support_email, null, 'an invalid email is dropped, never linked');
  assert.equal(values.business_name, null, 'a non-canonical value is dropped');
  assert.ok(!('revision' in values) && !('updated_by' in values));
  assert.deepEqual(publicSeller(null), emptySeller());
  assert.deepEqual(publicSeller('text'), emptySeller());
  assert.equal(mailtoHref('help@example.test'), 'mailto:help@example.test');
  for (const bad of ['javascript:alert(1)', 'help@example.test?subject=x', 'a@b@example.test', 'help@example.test\nBcc:x@example.test', null]) {
    assert.equal(mailtoHref(bad), null, String(bad));
  }
  assert.equal(telHref('02-000-0001'), 'tel:020000001');
  assert.equal(telHref('1500-0001'), 'tel:15000001');
  for (const bad of ['javascript:1', '02-000-0001;ext', '+82-2-000-0001', '02-000-0000', null]) assert.equal(telHref(bad), null, String(bad));
});

test('SELLER-UNIT-05: the settings page is in the settings menu and survives the second-factor step', () => {
  assert.equal(studioSellerPath, '/studio/settings/seller');
  assert.deepEqual(settingsNavFor('/studio').find((item) => item.href === studioSellerPath), { href: '/studio/settings/seller', name: '판매자·고객지원' });
  assert.equal(safeStudioPath('/studio/settings/seller'), '/studio/settings/seller');
  assert.equal(safeStudioPath('/studio/settings/seller/x'), '/studio');
});

test('SELLER-UNIT-06: English pages use saved English values and international numbers; the history keeps known fields only', () => {
  const both = { ...SELLER, business_name_en: 'Synthetic Shop' };
  assert.deepEqual([sellerFor('en', both).business_name, sellerFor('en', both).representative, sellerFor('ko', both).business_name], ['Synthetic Shop', '합성 대표자', '합성상점 코코']);
  assert.deepEqual(['02-000-0001', '031-000-0001', '1500-0001', '070-0000-0001'].map(internationalPhone), ['+82 2-000-0001', '+82 31-000-0001', '1500-0001', '070-0000-0001']);
  assert.deepEqual(sellerHistory([{ revision: 2, saved_at: 'x', changed: ['address', 'other'], before: {}, after: {} }]), [{ revision: 2, saved_at: 'x', changed: ['address'], before: {}, after: {} }]);
  assert.deepEqual(sellerHistory(null), []);
});

test('support hours and days off hold a text per language in the one saved line (DEC-149)', () => {
  const line = joinLanguages(['평일 10:00~17:00', 'Mon–Fri, 10 AM–5 PM KST', '平日10:00〜17:00']);
  assert.equal(line, '평일 10:00~17:00 | Mon–Fri, 10 AM–5 PM KST | 平日10:00〜17:00');
  assert.deepEqual(languageParts(line), ['평일 10:00~17:00', 'Mon–Fri, 10 AM–5 PM KST', '平日10:00〜17:00']);
  const parsed = parseSeller({ support_hours: line, closed_days: '토·일요일' });
  assert.equal(parsed.ok, true);
  assert.deepEqual(['ko', 'en', 'ja'].map((locale) => sellerFor(locale, parsed.values).support_hours), languageParts(line));
  assert.deepEqual(['ko', 'en', 'ja'].map((locale) => sellerFor(locale, parsed.values).closed_days), ['토·일요일', '토·일요일', '토·일요일'], 'one text alone is everybody’s');
  // A missing language falls back; the separator never reaches a reader.
  const some = { ...parsed.values, support_hours: normalizeSellerField('support_hours', joinLanguages(['평일', 'Weekdays', ''])) };
  assert.deepEqual(['ko', 'en', 'ja'].map((locale) => sellerFor(locale, some).support_hours), ['평일', 'Weekdays', 'Weekdays']);
  assert.equal(joinLanguages(['평일', '', '']), '평일');
  assert.equal(joinLanguages(['a|b', 'c', 'd']).split('|').length, 3, 'a typed separator cannot shift the languages');
  assert.match(sellerFieldError('support_hours', '평일 | 평일 | 平日') ?? '', /한글/);
  assert.equal(sellerFor('en', emptySeller()).support_hours, null);
});
