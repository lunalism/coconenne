// What does not fit together in the seller's public details, in words for the operator. Pure module with relative imports for node --test.
// One judgement for Studio → 판매자·고객지원 and → 판매 준비. Nothing here is stored, filled in or sent.
import type { AiSupport } from '../commerce/ai-support.ts';
import { filingStates, sellerFields, type Filing, type SellerKey, type SellerValues } from '../commerce/seller.ts';
import { policyTexts, unsettled } from '../policies/content.ts';
import { aiCallsId } from '../policies/ai-calls.ts';
import type { PolicyText } from '../policies/types.ts';

const languages = ['ko', 'en', 'ja'] as const;
const languageName = { ko: '한국어', en: '영어', ja: '일본어' } as const;
type Language = (typeof languages)[number];

/** How far the report is, apart from whether its number is entered. `filing` undefined: it could not be read; null: nothing was ever saved. */
export type FilingView = { state: 'unread' | 'unknown' | Filing['status']; label: string; number: boolean; authority: boolean; problem: string | null };
export function filingView(filing: Filing | null | undefined, values: Pick<SellerValues, 'mail_order_number' | 'registration_authority'>): FilingView {
  const number = values.mail_order_number !== null, authority = values.registration_authority !== null, done = filing?.status === 'reported' || filing?.status === 'accepted';
  const empty = [!number && '신고번호', !authority && '신고 기관'].filter(Boolean).join('와 ');
  return { state: filing === undefined ? 'unread' : filing?.status ?? 'unknown', label: filing === undefined ? '읽지 못함' : filing ? filingStates[filing.status] : '미확인', number, authority,
    problem: done && empty ? `‘${filingStates[filing!.status]}’로 적혀 있지만 ${empty}이(가) 비어 있습니다. 신고증을 보고 입력해 주세요.`
      : filing === null && (number || authority) ? '입력한 신고 정보는 있지만 진행 상태를 저장한 기록이 없습니다. 실제로 신고가 끝났는지 확인한 뒤 상태를 저장해 주세요.'
      : number && !authority ? '신고번호는 있지만 신고 기관이 비어 있습니다.' : !number && authority ? '신고 기관은 있지만 신고번호가 비어 있습니다.' : null };
}

export type SellerNotice = { key: 'filing' | 'ai-policy' | 'hosting' | 'identity' | 'unread'; text: string; page: string; link: string };
export type NoticeFacts = {
  values: SellerValues; filing: Filing | null | undefined; hosting: string | null; ai: AiSupport | null;
  /** The privacy policy visitors read now. Null: none is in force. Undefined: it could not be read. */
  privacy: Partial<Record<Language, PolicyText | null>>;
  /** Published policies whose copied identity is no longer the saved one. */
  identity: readonly { title: string; changed: readonly SellerKey[] }[];
};
const knownHosts = ['Netlify', 'Vercel'] as const;
const said = (text: PolicyText) => policyTexts(text).join('\n');
const hostsIn = (text: PolicyText) => knownHosts.filter((name) => said(text).includes(name));
export type PrivacyPart = { /** Hosting companies the text names. */ hosts: string[]; /** none: no clause. open: written, `unsettled` lines still to be confirmed. */ clause: 'none' | 'open' | 'set'; unsettled: number };
/** What one privacy text says about the host and the telephone assistant. Null: there is no such text. Undefined: it could not be read. */
export function privacyPart(text: PolicyText | null | undefined): PrivacyPart | null | undefined {
  if (!text) return text;
  const clause = text.clauses.find((one) => one.id === aiCallsId), open = clause ? policyTexts({ title: '', description: '', summary: [], clauses: [clause] }).filter((line) => unsettled.test(line)).length : 0;
  return { hosts: hostsIn(text), clause: !clause ? 'none' : open ? 'open' : 'set', unsettled: open };
}
const list = (codes: readonly Language[]) => codes.map((code) => languageName[code]).join(', ');

export function sellerNotices({ values, filing, hosting, ai, privacy, identity }: NoticeFacts): SellerNotice[] {
  const out: SellerNotice[] = [], report = filingView(filing, values), read = languages.filter((code) => privacy[code] !== undefined), unread = languages.filter((code) => privacy[code] === undefined);
  if (report.problem) out.push({ key: 'filing', text: report.problem, page: 'seller#filing', link: '신고 정보 확인' });
  if (ai?.visible) {
    const without = read.filter((code) => privacyPart(privacy[code])?.clause !== 'set');
    if (without.length) out.push({ key: 'ai-policy', text: `AI 상담 번호는 공개되어 있지만, 지금 시행 중인 개인정보 처리방침(${list(without)})에는 확정된 AI 전화상담 안내가 없습니다.`, page: 'policies#privacy-ready', link: '정책 확인' });
  }
  const host = knownHosts.find((name) => hosting?.toLowerCase().includes(name.toLowerCase()));
  if (host) {
    const other = read.flatMap((code) => { const text = privacy[code], named = text ? hostsIn(text) : []; return text && !named.includes(host) ? [`${languageName[code]} ${named.join('·') || '적혀 있지 않음'}`] : []; });
    if (other.length) out.push({ key: 'hosting', text: `홈페이지 하단의 호스팅 업체는 ${hosting}이지만 시행 중인 개인정보 처리방침은 다릅니다: ${other.join(', ')}.`, page: 'policies#privacy-ready', link: '정책 확인' });
  }
  for (const { title, changed } of identity) if (changed.length) out.push({ key: 'identity', text: `공개 중인 ${title}에는 바꾸기 전 정보가 적혀 있습니다: ${changed.map((key) => sellerFields[key].label.replace(' (선택)', '')).join(', ')}.`, page: 'policies', link: '정책 확인' });
  if (unread.length && (ai?.visible || host)) out.push({ key: 'unread', text: `개인정보 처리방침(${list(unread)})을 읽지 못해 대조하지 못했습니다.`, page: 'policies', link: '정책 확인' });
  return out;
}
