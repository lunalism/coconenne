// The telephone assistant (Studio → 설정 → 판매자·고객지원, migration 32): its own number, apart from the main one, and its own switch.
// Pure module with relative imports for node --test. No number is written here: it comes from Studio only.
import type { Locale } from '../i18n/config.ts';
import { cleanSellerText, formatPhone, sellerFieldError } from './seller.ts';

const languages = ['ko', 'en', 'ja'] as const satisfies readonly Locale[];
type Text = `${'name' | 'hours' | 'notice'}_${(typeof languages)[number]}`;
export const aiTexts = (['name', 'hours', 'notice'] as const).flatMap((kind) => languages.map((code) => `${kind}_${code}` as Text));
export type AiSupport = { visible: boolean; phone: string | null } & Record<Text, string | null>;
export const aiLimits = { name: 40, hours: 100, notice: 400 } as const;
const limit = (key: Text) => aiLimits[key.split('_')[0] as keyof typeof aiLimits];

/** The starting texts. Hours start empty: nothing says when calls are answered until the operator has checked it. */
export const aiStart: AiSupport = {
  visible: false, phone: null, name_ko: '코코', name_en: 'COCO', name_ja: 'ココ', hours_ko: null, hours_en: null, hours_ja: null,
  notice_ko: 'AI 상담원 코코가 상품과 이용 방법을 안내합니다. 통화 내용은 녹음됩니다. 개인정보나 결제정보는 말씀하지 마세요. 주문 확인과 환불은 이메일로 문의해 주세요.',
  notice_en: 'COCO is an AI assistant that answers questions about our products and how to use them. Calls are recorded. Please don’t share personal or payment details. For orders and refunds, or if you’re outside Korea, please email us.',
  notice_ja: 'AIのココが、商品や使い方をご案内します。通話は録音されます。個人情報やお支払い情報は話さないでください。ご注文の確認や返金、韓国以外からのお問い合わせは、メールをご利用ください。',
};

const invisible = /[<>\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/;
const textOk = (key: Text, value: unknown) => value === null || (typeof value === 'string' && value !== '' && value === value.trim() && [...value].length <= limit(key) && !invisible.test(value));
const phoneOk = (value: unknown) => value === null || (typeof value === 'string' && value !== '' && sellerFieldError('support_phone', value) === null);
/** What must be there before visitors may see the number. */
export const aiMissing = (data: AiSupport): string[] => [!data.phone && '전화번호', ...languages.flatMap((code) => [!data[`name_${code}`] && `${aiLanguage[code]} 이름`, !data[`notice_${code}`] && `${aiLanguage[code]} 안내 문구`])].filter((item): item is string => !!item);
export const aiLanguage = { ko: '한국어', en: '영어', ja: '일본어' } as const;

/** Stored details, or null when anything in them is not what it should be. */
export function aiSupportFrom(data: unknown): AiSupport | null {
  if (!data || typeof data !== 'object') return null;
  const row = data as Record<string, unknown>;
  if (typeof row.visible !== 'boolean' || row.phone === undefined || !phoneOk(row.phone) || aiTexts.some((key) => row[key] === undefined || !textOk(key, row[key]))) return null;
  const known = { visible: row.visible, phone: row.phone, ...Object.fromEntries(aiTexts.map((key) => [key, row[key]])) } as AiSupport;
  return known.visible && aiMissing(known).length ? null : known;
}
/** public.ai_support(): null while the switch is off. Anything unexpected counts as off. */
export const publicAiSupport = (data: unknown): AiSupport | null => (data && typeof data === 'object' && !('visible' in data) ? aiSupportFrom({ ...data, visible: true }) : null);

export function parseAiSupport(form: { get(name: string): unknown }): { data: AiSupport; error: string | null } {
  const typed = cleanSellerText(form.get('phone')), phone = typed === null ? null : formatPhone(typed);
  const data = { visible: form.get('visible') === 'on', phone, ...Object.fromEntries(aiTexts.map((key) => [key, cleanSellerText(form.get(key))])) } as AiSupport;
  const missing = data.visible ? aiMissing(data) : [];
  const long = aiTexts.find((key) => !textOk(key, data[key]));
  return { data, error: !phoneOk(phone) ? sellerFieldError('support_phone', phone)
    : long ? `${aiLabel(long)}: ${limit(long)}자까지 쓸 수 있고 < > 는 넣을 수 없습니다.`
    : missing.length ? `공개하려면 먼저 채워 주세요: ${missing.join(', ')}.` : null };
}

export const aiLabel = (key: keyof AiSupport): string => key === 'visible' ? 'AI 상담 공개' : key === 'phone' ? 'AI 상담 전화번호'
  : `${{ name: '상담원 이름', hours: '상담 가능 시간', notice: '안내 문구' }[key.split('_')[0] as 'name' | 'hours' | 'notice']} (${aiLanguage[key.split('_')[1] as Locale]})`;
export const aiKeys = ['visible', 'phone', ...aiTexts] as const;
export const aiChanges = (from: AiSupport, to: AiSupport): string[] => aiKeys.filter((key) => from[key] !== to[key])
  .map((key) => `${aiLabel(key)}: ${key === 'visible' ? (to.visible ? '켜기' : '끄기') : to[key] ?? '비움'}`);

/** What one language's pages print. */
export type AiContact = { label: string; phone: string; hours: string | null; notice: string };
export function aiContact(data: AiSupport | null, locale: Locale): AiContact | null {
  if (!data?.visible || !data.phone || aiMissing(data).length) return null;
  const name = data[`name_${locale}`]!;
  return { label: locale === 'en' ? `AI Assistant · ${name}` : locale === 'ja' ? `AI電話サポート・${name}` : `AI 상담 ${name}`, phone: data.phone, hours: data[`hours_${locale}`], notice: data[`notice_${locale}`]! };
}

export type AiRow = { id: number; data: unknown; note: string | null; restored_from: number | null; at: string };
