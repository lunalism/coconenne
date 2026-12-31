// Operator Telegram notifications (DEC-058): settings gate, message content, bounded send with
// redacted errors, and the operator-visible delivery state. Every token, chat id, order and title
// here is synthetic (TEST ONLY); fetch is mocked, nothing reaches Telegram.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { noticeView, type NoticeRow } from '../lib/admin/notifications.ts';
import { safeStudioPath, studioOrderPath } from '../lib/admin/paths.ts';
import { safeNextPath } from '../lib/auth/policy.ts';
import {
  NOTICE_BUTTON, NOTICE_HEADING, cleanText, notificationErrorLabel, sendTelegram, telegramSettings, transferMessage, type TelegramSettings,
} from '../lib/notify/telegram.ts';

const TOKEN = '123456789:TEST_ONLY_not_a_real_bot_token_abcdef';
const SECRET_PART = TOKEN.split(':')[1];
const CHAT = '100000001';
const ORDER = '5d6c9a43-8c7b-4a7f-9d3c-0d1e2f3a4b5c';
const prod = { TELEGRAM_BOT_TOKEN: TOKEN, TELEGRAM_CHAT_ID: CHAT, VERCEL: '1', VERCEL_ENV: 'production', COCONENNE_SERVICE: 'production', COCONENNE_SITE_URL: 'https://coconenne.net' };

test('NOTIFY-UNIT-01: sending is on only in Vercel Production with both values and an https origin', () => {
  const on = telegramSettings(prod);
  assert.equal(on.ok, true);
  if (on.ok) {
    assert.equal(on.api, 'https://api.telegram.org');
    assert.equal(on.origin, 'https://coconenne.net');
    assert.equal(on.timeoutMs, 6000);
    assert.equal(on.test, false);
  }
  assert.deepEqual(telegramSettings({ ...prod, TELEGRAM_BOT_TOKEN: '' }), { ok: false, reason: 'missing' });
  assert.deepEqual(telegramSettings({ ...prod, TELEGRAM_CHAT_ID: ' ' }), { ok: false, reason: 'missing' });
  assert.deepEqual(telegramSettings({}), { ok: false, reason: 'missing' });
  assert.deepEqual(telegramSettings({ ...prod, TELEGRAM_BOT_TOKEN: 'not-a-token' }), { ok: false, reason: 'invalid' });
  assert.deepEqual(telegramSettings({ ...prod, TELEGRAM_CHAT_ID: '@channel' }), { ok: false, reason: 'invalid' });
  // Local runs, previews, builds and tests never send to Telegram.
  assert.deepEqual(telegramSettings({ ...prod, VERCEL_ENV: 'preview' }), { ok: false, reason: 'not_production' });
  assert.deepEqual(telegramSettings({ ...prod, COCONENNE_SERVICE: undefined }), { ok: false, reason: 'not_production' });
  assert.deepEqual(telegramSettings({ ...prod, VERCEL_ENV: 'development' }), { ok: false, reason: 'not_production' });
  assert.deepEqual(telegramSettings({ ...prod, COCONENNE_SITE_URL: '' }), { ok: false, reason: 'no_origin' });
  assert.deepEqual(telegramSettings({ ...prod, COCONENNE_SITE_URL: 'http://127.0.0.1:3000' }), { ok: false, reason: 'no_origin' });
  // TEST ONLY API: http loopback, never on Vercel; the production timeout is the upper bound.
  const local = { TELEGRAM_BOT_TOKEN: TOKEN, TELEGRAM_CHAT_ID: CHAT, COCONENNE_SITE_URL: 'http://127.0.0.1:3277' };
  const testApi = telegramSettings({ ...local, COCONENNE_TELEGRAM_TEST_API: 'http://127.0.0.1:54329/telegram/', COCONENNE_TELEGRAM_TEST_TIMEOUT_MS: '500' });
  assert.equal(testApi.ok && testApi.api, 'http://127.0.0.1:54329/telegram');
  assert.equal(testApi.ok && testApi.timeoutMs, 500);
  assert.deepEqual(telegramSettings({ ...prod, COCONENNE_TELEGRAM_TEST_API: 'http://127.0.0.1:54329/telegram' }), { ok: false, reason: 'invalid' });
  assert.deepEqual(telegramSettings({ ...local, COCONENNE_TELEGRAM_TEST_API: 'https://api.telegram.org' }), { ok: false, reason: 'invalid' });
  assert.deepEqual(telegramSettings({ ...local, COCONENNE_TELEGRAM_TEST_API: 'http://example.test/telegram' }), { ok: false, reason: 'invalid' });
  const slow = telegramSettings({ ...local, COCONENNE_TELEGRAM_TEST_API: 'http://127.0.0.1:1', COCONENNE_TELEGRAM_TEST_TIMEOUT_MS: '60000' });
  assert.equal(slow.ok && slow.timeoutMs, 6000);
  // A production timeout override is ignored.
  const ignored = telegramSettings({ ...prod, COCONENNE_TELEGRAM_TEST_TIMEOUT_MS: '100' });
  assert.equal(ignored.ok && ignored.timeoutMs, 6000);
});

test('NOTIFY-UNIT-02: the message carries only reference, title, amount and one Studio URL button', () => {
  const message = transferMessage({ orderId: ORDER, orderNumber: 'CN-261212-ABCD1234', title: '365일 일본어 바른 글씨 습관 — 1월호', amountKrw: 1500 }, 'https://coconenne.net');
  assert.equal(message.text.split('\n')[0], NOTICE_HEADING);
  assert.equal(NOTICE_HEADING, '입금 확인 요청 · 실제 입금 확인 전');
  assert.match(message.text, /주문 CN-261212-ABCD1234/);
  assert.match(message.text, /상품 365일 일본어 바른 글씨 습관 — 1월호/);
  assert.match(message.text, /금액 ₩1,500/);
  assert.deepEqual(message.reply_markup, { inline_keyboard: [[{ text: NOTICE_BUTTON, url: `https://coconenne.net/studio/orders/${ORDER}` }]] });
  assert.equal(NOTICE_BUTTON, '스튜디오에서 주문 확인');
  assert.ok(!('parse_mode' in message));
  assert.doesNotMatch(message.text, /입금자|예금주|계좌|@|download|다운로드|http/);
  // Titles cannot inject lines, markup characters stay literal (plain text), long titles are capped.
  const hostile = transferMessage({ orderId: ORDER, orderNumber: 'CN-1', title: 'A\n‮evil <b>x</b>\u0000 '.concat('가'.repeat(300)), amountKrw: 0 }, 'https://coconenne.net');
  const line = hostile.text.split('\n').find((text) => text.startsWith('상품 '))!;
  assert.ok(!/[\u0000‮]/.test(line));
  assert.ok(line.includes('<b>x</b>'));
  assert.ok([...line].length <= 3 + 120);
  assert.equal(cleanText('\u0007 \t ', 10), '—');
  assert.throws(() => transferMessage({ orderId: 'not-a-uuid', orderNumber: 'x', title: 'y', amountKrw: 1 }, 'https://coconenne.net'));
  assert.throws(() => transferMessage({ orderId: ORDER, orderNumber: 'x', title: 'y', amountKrw: 1.5 }, 'https://coconenne.net'));
});

const settings: TelegramSettings = { ok: true, token: TOKEN, chatId: CHAT, api: 'https://api.telegram.org', origin: 'https://coconenne.net', timeoutMs: 200, test: false };
const message = transferMessage({ orderId: ORDER, orderNumber: 'CN-1', title: 'TEST ONLY', amountKrw: 1500 }, 'https://coconenne.net');
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const leaks = (value: unknown) => {
  const text = JSON.stringify(value);
  return text.includes(SECRET_PART) || text.includes(CHAT) || text.includes('api.telegram.org');
};

test('NOTIFY-UNIT-03: one bounded sendMessage; failures become short codes without token, chat id, URL or body', async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const ok = await sendTelegram(settings, message, (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return json(200, { ok: true, result: { message_id: 7, chat: { id: Number(CHAT), first_name: 'Synthetic' } } });
  }) as typeof fetch);
  assert.deepEqual(ok, { ok: true });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `https://api.telegram.org/bot${TOKEN}/sendMessage`);
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.redirect, 'error');
  assert.ok(calls[0].init.signal instanceof AbortSignal);
  const body = JSON.parse(String(calls[0].init.body));
  assert.deepEqual(Object.keys(body).sort(), ['chat_id', 'link_preview_options', 'reply_markup', 'text']);
  assert.equal(body.chat_id, CHAT);

  const cases: [string, typeof fetch, object][] = [
    ['401', (async () => json(401, { ok: false, error_code: 401, description: `Unauthorized ${TOKEN}` })) as typeof fetch, { ok: false, error: 'api_401', uncertain: false }],
    ['400 chat', (async () => json(400, { ok: false, description: `Bad Request: chat ${CHAT} not found` })) as typeof fetch, { ok: false, error: 'api_400', uncertain: false }],
    ['429', (async () => json(429, { ok: false, parameters: { retry_after: 5 } })) as typeof fetch, { ok: false, error: 'api_429', uncertain: false }],
    ['502 html', (async () => new Response('<html>bad gateway</html>', { status: 502 })) as typeof fetch, { ok: false, error: 'api_502', uncertain: true }],
    ['ok false', (async () => json(200, { ok: false })) as typeof fetch, { ok: false, error: 'bad_response', uncertain: true }],
    ['not json', (async () => new Response('nope', { status: 200 })) as typeof fetch, { ok: false, error: 'bad_response', uncertain: true }],
    ['network', (async () => { throw new TypeError(`fetch failed https://api.telegram.org/bot${TOKEN}/sendMessage`); }) as typeof fetch, { ok: false, error: 'network', uncertain: true }],
  ];
  for (const [name, fetcher, expected] of cases) {
    const result = await sendTelegram(settings, message, fetcher);
    assert.deepEqual(result, expected, name);
    assert.ok(!leaks(result), `${name} leaks`);
  }
  // A real timeout: the stand-in never answers; the signal aborts within the bound.
  const started = Date.now();
  const timedOut = await sendTelegram(settings, message, ((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
    init.signal!.addEventListener('abort', () => reject(init.signal!.reason));
  })) as typeof fetch);
  assert.deepEqual(timedOut, { ok: false, error: 'timeout', uncertain: true });
  assert.ok(Date.now() - started < 2000);
});

test('NOTIFY-UNIT-04: operator-visible delivery state and when a controlled retry is offered', () => {
  const now = Date.parse('2026-12-12T03:00:00Z');
  const base: NoticeRow = { state: 'queued', attempts: 0, last_error: null, last_attempt_at: null, accepted_at: null, lease_until: null };
  assert.equal(noticeView(null, true, now), null);
  assert.deepEqual(noticeView(base, true, now), { label: '알림 대기', tone: 'warn', detail: '아직 시도 안 함 · 아직 보내지 않았습니다.', retry: true, retryLabel: '지금 보내기', duplicateRisk: false });
  const accepted = noticeView({ ...base, state: 'provider_accepted', attempts: 1, accepted_at: '2026-12-12T02:59:00Z' }, true, now)!;
  assert.equal(accepted.retry, false);
  assert.match(accepted.detail, /읽음 확인은 아님/);
  const sending = noticeView({ ...base, state: 'attempted', attempts: 1, lease_until: '2026-12-12T03:00:30Z' }, true, now)!;
  assert.equal(sending.label, '보내는 중');
  assert.equal(sending.retry, false);
  const stale = noticeView({ ...base, state: 'attempted', attempts: 1, lease_until: '2026-12-12T02:59:00Z' }, true, now)!;
  assert.deepEqual([stale.label, stale.retry, stale.duplicateRisk], ['결과 불명', true, true]);
  const refused = noticeView({ ...base, state: 'failed', attempts: 1, last_error: 'api_401' }, true, now)!;
  assert.deepEqual([refused.label, refused.retry, refused.duplicateRisk], ['알림 실패', true, false]);
  const timeout = noticeView({ ...base, state: 'failed', attempts: 2, last_error: 'timeout' }, true, now)!;
  assert.deepEqual([timeout.retry, timeout.duplicateRisk], [true, true]);
  assert.match(timeout.detail, /시도 2회 · 응답 시간 초과/);
  // No retry once the order no longer awaits payment, or when the server skipped it for that reason.
  assert.equal(noticeView({ ...base, state: 'failed', attempts: 1, last_error: 'timeout' }, false, now)!.retry, false);
  const closed = noticeView({ ...base, state: 'failed', last_error: 'order_not_awaiting' }, true, now)!;
  assert.deepEqual([closed.label, closed.retry], ['보내지 않음', false]);
  for (const code of ['timeout', 'network', 'api_400', 'api_401', 'api_429', 'api_503', 'api_418', 'bad_response', 'unknown']) {
    assert.ok(notificationErrorLabel(code).length > 0, code);
  }
});

test('NOTIFY-UNIT-05: the exact-order path survives Google login and the second-factor step; nothing else does', () => {
  const path = studioOrderPath(ORDER);
  assert.equal(path, `/studio/orders/${ORDER}`);
  assert.equal(safeNextPath(path), path);
  assert.equal(safeStudioPath(path), path);
  for (const bad of [`/studio/orders/${ORDER.toUpperCase()}`, `/studio/orders/${ORDER}/x`, `/studio/orders/${ORDER}?x=1`, '/studio/orders/../settings',
    `//evil.test/studio/orders/${ORDER}`, `/studio/orders/${ORDER.slice(0, -1)}`]) {
    assert.equal(safeStudioPath(bad), '/studio', bad);
  }
  assert.throws(() => studioOrderPath('../../x'));
});
