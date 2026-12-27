// Operator notifications through the Telegram Bot API (sendMessage only). Pure module: no Next.js,
// Supabase or 'server-only' imports, so node --test can exercise it with a mocked fetch. Server code
// calls it from lib/notify/operator.ts; nothing here is bundled for the browser.
//
// Never logged or returned: the bot token, the chat id, request URLs and raw API responses. Errors
// become short fixed codes ('timeout', 'network', 'api_401', ...).

import { siteOriginFrom } from '../auth/policy.ts';
import { studioOrderPath } from '../admin/paths.ts';
import { isLocal, isService } from '../site/environment.ts';

type Env = Record<string, string | undefined>;

export type TelegramSettings = { ok: true; token: string; chatId: string; api: string; origin: string; timeoutMs: number; test: boolean };
/**
 * Why sending is off. missing: no token or chat id. invalid: a value has the wrong shape (values are
 * never shown). not_production: anywhere but the real site (local runs, previews, builds, tests),
 * unless the loopback test API is configured. no_origin: COCONENNE_SITE_URL is missing or not https.
 */
export type TelegramOff = { ok: false; reason: 'missing' | 'invalid' | 'not_production' | 'no_origin' };

const TOKEN = /^\d{5,16}:[A-Za-z0-9_-]{30,80}$/;
const CHAT = /^-?\d{1,20}$/;
export const TELEGRAM_TIMEOUT_MS = 6000;
const DEFAULT_API = 'https://api.telegram.org';

/**
 * Sending needs TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, an https COCONENNE_SITE_URL and the real site (isService).
 * TEST ONLY: COCONENNE_TELEGRAM_TEST_API (an http loopback URL, refused on a deployment) replaces the Telegram API
 * and the production requirement, so browser tests talk to a local stand-in and never to Telegram.
 */
export function telegramSettings(env: Env): TelegramSettings | TelegramOff {
  const token = env.TELEGRAM_BOT_TOKEN?.trim() ?? '';
  const chatId = env.TELEGRAM_CHAT_ID?.trim() ?? '';
  if (!token || !chatId) return { ok: false, reason: 'missing' };
  if (!TOKEN.test(token) || !CHAT.test(chatId)) return { ok: false, reason: 'invalid' };
  const testApi = env.COCONENNE_TELEGRAM_TEST_API?.trim();
  let test = false;
  if (testApi) {
    if (!isLocal(env)) return { ok: false, reason: 'invalid' };
    let parsed: URL;
    try { parsed = new URL(testApi); } catch { return { ok: false, reason: 'invalid' }; }
    if (parsed.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(parsed.hostname)) return { ok: false, reason: 'invalid' };
    test = true;
  } else if (!isService(env)) {
    return { ok: false, reason: 'not_production' };
  }
  let origin: string | null = null;
  try { origin = siteOriginFrom(env); } catch { origin = null; }
  if (!origin || (!test && !origin.startsWith('https://'))) return { ok: false, reason: 'no_origin' };
  const override = Number(env.COCONENNE_TELEGRAM_TEST_TIMEOUT_MS);
  const timeoutMs = test && Number.isInteger(override) && override >= 100 && override <= TELEGRAM_TIMEOUT_MS ? override : TELEGRAM_TIMEOUT_MS;
  return { ok: true, token, chatId, api: test ? testApi!.replace(/\/+$/, '') : DEFAULT_API, origin, timeoutMs, test };
}

/** Operator-facing description of the configuration state (no values). */
export const telegramStatusLabel: Record<TelegramOff['reason'] | 'ready', string> = {
  ready: '텔레그램 알림 사용 중',
  missing: '텔레그램 알림이 설정되지 않았습니다 (TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID).',
  invalid: '텔레그램 알림 설정 값의 형식이 올바르지 않습니다. 값을 다시 입력해 주세요.',
  not_production: '이 환경(로컬·미리보기)에서는 텔레그램 알림을 보내지 않습니다.',
  no_origin: '사이트 주소(COCONENNE_SITE_URL, https)가 없어 텔레그램 알림을 보내지 않습니다.',
};

export type TransferNotice = { orderId: string; orderNumber: string; title: string; amountKrw: number };
export const NOTICE_HEADING = '입금 확인 요청 · 실제 입금 확인 전';
export const NOTICE_BUTTON = '스튜디오에서 주문 확인';

/** Display text only: control and invisible formatting characters removed, whitespace collapsed, length capped. */
export function cleanText(value: string, max: number): string {
  const text = value.replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, ' ').replace(/\s+/g, ' ').trim();
  const chars = [...text];
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : text || '—';
}

const won = (amount: number) => `₩${amount.toLocaleString('en-US')}`;

/**
 * The message: order reference, product title and expected amount, plus one URL button to the order in
 * Studio. Plain text (no parse_mode), so a title can never inject markup. Nothing about the customer,
 * the depositor, bank accounts, downloads or credentials.
 */
export function transferMessage(notice: TransferNotice, origin: string) {
  if (!Number.isInteger(notice.amountKrw) || notice.amountKrw < 0) throw new Error('Amount must be a non-negative integer.');
  const url = new URL(studioOrderPath(notice.orderId), origin).toString();
  const text = [
    NOTICE_HEADING,
    '',
    `주문 ${cleanText(notice.orderNumber, 40)}`,
    `상품 ${cleanText(notice.title, 120)}`,
    `금액 ${won(notice.amountKrw)}`,
    '',
    '통장 입금 내역을 확인한 뒤 스튜디오에서 입금 확인을 진행하세요. 이 메시지로는 입금이 확인되지 않습니다.',
  ].join('\n');
  return { text, reply_markup: { inline_keyboard: [[{ text: NOTICE_BUTTON, url }]] } };
}

export type SendResult = { ok: true } | { ok: false; error: string; uncertain: boolean };

/**
 * One sendMessage call with a hard timeout. `uncertain` marks failures after which Telegram may still have
 * accepted the message (timeout, network error, unreadable answer): a retry can then produce a duplicate.
 * The result never contains the token, chat id, URL or response body.
 */
export async function sendTelegram(settings: TelegramSettings, message: ReturnType<typeof transferMessage>,
  fetcher: typeof fetch = fetch): Promise<SendResult> {
  let response: Response;
  try {
    response = await fetcher(`${settings.api}/bot${settings.token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: settings.chatId, text: message.text, reply_markup: message.reply_markup,
        link_preview_options: { is_disabled: true } }),
      signal: AbortSignal.timeout(settings.timeoutMs),
      redirect: 'error',
      cache: 'no-store',
    });
  } catch (error) {
    const name = typeof error === 'object' && error !== null && 'name' in error ? String((error as { name: unknown }).name) : '';
    return { ok: false, error: name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'network', uncertain: true };
  }
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  if (!response.ok) {
    const status = /^\d{3}$/.test(String(response.status)) ? response.status : 0;
    // 5xx: Telegram may or may not have processed it; 4xx: refused.
    return { ok: false, error: `api_${status}`, uncertain: status >= 500 || status === 0 };
  }
  if (typeof body !== 'object' || body === null || (body as { ok?: unknown }).ok !== true) {
    return { ok: false, error: 'bad_response', uncertain: true };
  }
  return { ok: true };
}

/** Operator-facing explanation of a stored error code. */
export function notificationErrorLabel(code: string | null | undefined): string {
  if (!code) return '';
  if (code === 'timeout') return '응답 시간 초과 (텔레그램이 받았을 수도 있음)';
  if (code === 'network') return '네트워크 오류 (텔레그램이 받았을 수도 있음)';
  if (code === 'bad_response') return '알 수 없는 응답 (텔레그램이 받았을 수도 있음)';
  if (code === 'order_not_awaiting') return '주문이 더 이상 입금 대기가 아니어서 보내지 않음';
  if (code === 'api_401' || code === 'api_404') return '텔레그램이 봇 토큰을 거부함';
  if (code === 'api_400' || code === 'api_403') return '텔레그램이 요청을 거부함 (대화방 ID·봇 차단 여부 확인)';
  if (code === 'api_429') return '텔레그램 전송 한도 초과';
  if (/^api_5\d\d$/.test(code)) return '텔레그램 서버 오류 (받았을 수도 있음)';
  if (/^api_\d{3}$/.test(code)) return `텔레그램 오류 (${code.slice(4)})`;
  return '전송 실패';
}
