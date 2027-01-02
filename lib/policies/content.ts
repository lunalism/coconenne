// The text of one policy version as data: what is allowed in it, the details it can print, and how two languages compare.
// Pure module (relative imports only): shared by the visitor pages, the Studio editor and node --test. The database checks
// the same rules again (private.policy_content_ok, migration 22) and is the authority.
import { internationalPhone, mailtoHref, sellerFor, telHref, type SellerKey, type SellerValues } from '../commerce/seller.ts';
import { policyLocales, type Block, type Clause, type DocumentSlug, type PolicyLocale, type PolicyText } from './types.ts';

/** Marks a fact that is not settled yet. A published version must not contain it. */
export const unsettled = /확인 중|確認中|to be confirmed/i;

/** Saved details a policy can print. `key` null: about the version itself. */
export const policyTokens = {
  'business.name': { label: '상호', key: 'business_name' }, 'business.representative': { label: '대표자', key: 'representative' },
  'business.number': { label: '사업자등록번호', key: 'business_number' }, 'business.mail_order': { label: '통신판매업 신고번호', key: 'mail_order_number' },
  'business.address': { label: '사업장 주소', key: 'address' }, 'support.phone': { label: '고객 문의 전화', key: 'support_phone' },
  'support.email': { label: '고객 문의 이메일', key: 'support_email' }, 'support.hours': { label: '문의 응대 시간', key: 'support_hours' },
  'privacy.officer': { label: '개인정보 보호책임자', key: 'privacy_officer' }, 'privacy.email': { label: '개인정보 문의 이메일', key: 'privacy_email' },
  'privacy.phone': { label: '개인정보 문의 전화', key: 'privacy_phone' },
  'policy.effective': { label: '시행일', key: null }, 'policy.version': { label: '버전 번호', key: null },
} as const satisfies Record<string, { label: string; key: SellerKey | null }>;
export type PolicyToken = keyof typeof policyTokens;
export const isPolicyToken = (value: string): value is PolicyToken => Object.hasOwn(policyTokens, value);

/** Who the seller is: copied into a version when it is published, because changing it needs a new version. */
export const identityKeys = ['business_name', 'representative', 'business_number', 'address', 'mail_order_number', 'registration_authority',
  'business_name_en', 'representative_en', 'address_en', 'privacy_officer', 'business_name_ja', 'representative_ja', 'address_ja'] as const satisfies readonly SellerKey[];
/** The published identity over today's saved details; contact details are always today's. */
export function policySeller(saved: SellerValues | null, identity: Partial<Record<SellerKey, string | null>> | null): SellerValues | null {
  if (!saved || !identity) return saved;
  return { ...saved, ...Object.fromEntries(identityKeys.map((key) => [key, identity[key] ?? null])) } as SellerValues;
}
/** Saved details that no longer match what a published version names. The operator should publish a new version. */
export const identityChanges = (saved: SellerValues, identity: Partial<Record<SellerKey, string | null>>): SellerKey[] =>
  identityKeys.filter((key) => (identity[key] ?? null) !== saved[key]);

const link = /^(\/([a-z0-9][a-z0-9/-]*)?(#[a-z0-9-]+)?|#[a-z0-9-]+|https:\/\/[A-Za-z0-9.-]+\.[A-Za-z]{2,}(\/[A-Za-z0-9._~/?&=%#+-]*)?|mailto:[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+|tel:[0-9+-]+)$/;
/** Site paths, #clauses, https, mailto and tel. Never javascript:, data:, http: or //other-site. */
export const safeLink = (href: string) => link.test(href);

export type Inline = { type: 'text'; text: string } | { type: 'bold'; text: string } | { type: 'link'; text: string; href: string } | { type: 'token'; token: PolicyToken };
const marks = /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|\{\{([a-z_.]+)\}\}/g;
/** Text with links, bold and inserted details. Anything unknown or unsafe stays plain text. */
export function inline(text: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  const plain = (end: number) => { if (end > last) out.push({ type: 'text', text: text.slice(last, end) }); };
  for (const match of text.matchAll(marks)) {
    const [whole, label, href, bold, token] = match;
    const found: Inline | null = label !== undefined ? (safeLink(href) ? { type: 'link', text: label, href } : null) : bold !== undefined ? { type: 'bold', text: bold }
      : isPolicyToken(token) ? { type: 'token', token } : null;
    if (!found) continue;
    plain(match.index); out.push(found); last = match.index + whole.length;
  }
  plain(text.length);
  return out;
}

export type TokenContext = { locale: PolicyLocale; seller: SellerValues | null; effective: string | null; version: string };
export type TokenValue = { state: 'set'; text: string; href: string | null } | { state: 'pending' } | { state: 'unavailable' };
/** pending: the owner has not entered it. unavailable: it could not be read. The two are never shown alike. */
export function tokenValue(token: PolicyToken, context: TokenContext): TokenValue {
  const { key } = policyTokens[token];
  if (!key) {
    const text = token === 'policy.effective' ? context.effective : context.version;
    return text ? { state: 'set', text, href: null } : { state: 'pending' };
  }
  if (!context.seller) return { state: 'unavailable' };
  const value = sellerFor(context.locale, context.seller)[key];
  if (!value) return { state: 'pending' };
  const phone = key === 'support_phone' || key === 'privacy_phone';
  return { state: 'set', text: phone && context.locale !== 'ko' ? internationalPhone(value) : value, href: phone ? telHref(value) : key.endsWith('_email') ? mailtoHref(value) : null };
}

const forbidden = /[\u0001-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060-\u2064\ufeff]/u;
const chars = (value: string) => [...value].length;
export const blockKinds = { paragraph: '문단', heading: '소제목', list: '글머리 목록', steps: '번호 목록', table: '표', note: '안내 상자', seller: '사업자 정보' } as const;
export type BlockKind = keyof typeof blockKinds;
export const blockKind = (block: Block): BlockKind => typeof block === 'string' ? 'paragraph' : 'list' in block ? 'list' : 'steps' in block ? 'steps'
  : 'heading' in block ? 'heading' : 'note' in block ? 'note' : 'seller' in block ? 'seller' : 'table';
export const blockTexts = (block: Block): string[] => typeof block === 'string' ? [block] : 'list' in block ? [...block.list] : 'steps' in block ? [...block.steps]
  : 'heading' in block ? [block.heading] : 'note' in block ? [block.note] : 'rows' in block ? [block.label, ...block.head, ...block.rows.flat()] : [];
export const policyTexts = (text: PolicyText): string[] => [text.title, text.description, ...text.summary, ...text.clauses.flatMap((clause) => [clause.title, ...clause.body.flatMap(blockTexts)])];

export type ContentProblem = { clause: string | null; block?: number; text: string };
/** Why the text cannot be saved, in words for the operator. Empty when it can be. */
export function contentProblems(content: PolicyText): ContentProblem[] {
  const out: ContentProblem[] = [];
  const text = (value: string, max: number, name: string, clause: string | null, block?: number) => {
    const add = (why: string) => out.push({ clause, block, text: `${name}: ${why}` });
    if (!value.trim()) return add('비어 있습니다.');
    if (chars(value) > max) add(`${max.toLocaleString('ko-KR')}자까지 쓸 수 있습니다.`);
    if (forbidden.test(value)) add('줄바꿈이나 보이지 않는 문자는 넣을 수 없습니다.');
    for (const [, , href] of value.matchAll(/\[([^\]]*)\]\(([^)]*)\)/g)) if (!safeLink(href)) add(`연결할 수 없는 주소입니다 (${href.slice(0, 60)}). /refund, #조항, https:// 주소를 쓸 수 있습니다.`);
    for (const [, token] of value.matchAll(/\{\{([^}]*)\}\}/g)) if (!isPolicyToken(token)) add(`알 수 없는 삽입 정보입니다 (${token.slice(0, 40)}).`);
  };
  text(content.title, 120, '제목', null); text(content.description, 400, '소개', null);
  if (!content.summary.length || content.summary.length > 12) out.push({ clause: null, text: '핵심 요약은 1~12줄이어야 합니다.' });
  content.summary.forEach((line, n) => text(line, 400, `요약 ${n + 1}번째 줄`, null));
  if (!content.clauses.length || content.clauses.length > 60) out.push({ clause: null, text: '조항은 1~60개여야 합니다.' });
  const seen = new Set<string>();
  for (const clause of content.clauses) {
    if (!/^[a-z][a-z0-9-]{0,39}$/.test(clause.id)) out.push({ clause: clause.id, text: '주소 이름은 영문 소문자로 시작하고 소문자·숫자·하이픈만 쓸 수 있습니다.' });
    if (seen.has(clause.id)) out.push({ clause: clause.id, text: `주소 이름 ‘${clause.id}’이(가) 다른 조항과 같습니다.` });
    seen.add(clause.id);
    text(clause.title, 160, '조항 제목', clause.id);
    if (!clause.body.length || clause.body.length > 80) out.push({ clause: clause.id, text: '조항에는 내용이 1~80개 있어야 합니다.' });
    clause.body.forEach((block, n) => {
      const name = `${n + 1}번째 ${blockKinds[blockKind(block)]}`;
      if ('object' === typeof block && 'seller' in block) return;
      if (typeof block === 'object' && 'rows' in block && (!block.rows.length || block.rows.length > 60 || block.head.length > 8 || block.rows.some((row) => row.length !== block.head.length)))
        out.push({ clause: clause.id, block: n, text: `${name}: 표의 줄이나 칸 수가 맞지 않습니다.` });
      const max = blockKind(block) === 'paragraph' ? 4000 : blockKind(block) === 'heading' ? 160 : 2000;
      const texts = blockTexts(block);
      if (!texts.length) out.push({ clause: clause.id, block: n, text: `${name}: 비어 있습니다.` });
      texts.forEach((value) => text(value, max, name, clause.id, n));
    });
  }
  return out;
}

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const texts = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === 'string');
function block(value: unknown): Block | null {
  if (typeof value === 'string') return value;
  if (!record(value)) return null;
  if (texts(value.list)) return { list: value.list };
  if (texts(value.steps)) return { steps: value.steps };
  if (typeof value.heading === 'string') return { heading: value.heading };
  if (typeof value.note === 'string') return { note: value.note };
  if (value.seller === 'identity' || value.seller === 'contact' || value.seller === 'privacy') return { seller: value.seller };
  return typeof value.label === 'string' && texts(value.head) && Array.isArray(value.rows) && value.rows.every(texts) ? { label: value.label, head: value.head, rows: value.rows } : null;
}
/** Content from the database or the browser as a known shape, or null. Unknown keys are dropped. */
export function parseContent(value: unknown): PolicyText | null {
  if (!record(value) || typeof value.title !== 'string' || typeof value.description !== 'string' || !texts(value.summary) || !Array.isArray(value.clauses)) return null;
  const clauses: Clause[] = [];
  for (const item of value.clauses) {
    if (!record(item) || typeof item.id !== 'string' || typeof item.title !== 'string' || !Array.isArray(item.body)) return null;
    const body = item.body.map(block);
    if (body.some((entry) => entry === null)) return null;
    clauses.push({ id: item.id, title: item.title, body: body as Block[] });
  }
  return { title: value.title, description: value.description, summary: value.summary, clauses };
}

export type ClausePair = { id: string; ko: Clause | null; other: Clause | null; issue: 'missing_ko' | 'missing_other' | 'shape' | 'order' | null };
const shape = (clause: Clause) => clause.body.map((item) => `${blockKind(item)}${typeof item === 'object' && 'rows' in item ? `${item.head.length}x${item.rows.length}` : ''}`).join();
/** Korean and one translation clause by clause. Finds structure that differs; whether the wording means the same is for a person. */
export function compareClauses(ko: PolicyText, translated: PolicyText): ClausePair[] {
  const both = ko.clauses.filter((clause) => translated.clauses.some(({ id }) => id === clause.id)).map(({ id }) => id);
  const order = translated.clauses.map(({ id }) => id).filter((id) => both.includes(id));
  const pairs: ClausePair[] = ko.clauses.map((clause) => {
    const other = translated.clauses.find(({ id }) => id === clause.id) ?? null;
    return { id: clause.id, ko: clause, other, issue: !other ? 'missing_other' : shape(clause) !== shape(other) ? 'shape' : both.indexOf(clause.id) !== order.indexOf(clause.id) ? 'order' : null };
  });
  return [...pairs, ...translated.clauses.filter(({ id }) => !ko.clauses.some((clause) => clause.id === id)).map((clause): ClausePair => ({ id: clause.id, ko: null, other: clause, issue: 'missing_ko' }))];
}
export type VersionPair = { id: string; before: Clause | null; after: Clause | null; issue: 'added' | 'removed' | 'changed' | null };
/** Two versions in one language, clause by clause in the order of the later one; what was taken out comes last. */
export function versionPairs(before: PolicyText, after: PolicyText): VersionPair[] {
  return [...after.clauses.map((clause): VersionPair => { const old = before.clauses.find(({ id }) => id === clause.id) ?? null; return { id: clause.id, before: old, after: clause, issue: !old ? 'added' : JSON.stringify(old) === JSON.stringify(clause) ? null : 'changed' }; }),
    ...before.clauses.filter(({ id }) => !after.clauses.some((clause) => clause.id === id)).map((clause): VersionPair => ({ id: clause.id, before: clause, after: null, issue: 'removed' }))];
}
/** What differs between two versions in one language. */
export function contentChanges(before: PolicyText, after: PolicyText) {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  return {
    heading: before.title !== after.title || before.description !== after.description || !same(before.summary, after.summary),
    added: after.clauses.filter(({ id }) => !before.clauses.some((clause) => clause.id === id)),
    removed: before.clauses.filter(({ id }) => !after.clauses.some((clause) => clause.id === id)),
    changed: after.clauses.filter((clause) => { const old = before.clauses.find(({ id }) => id === clause.id); return old && !same(old, clause); }),
  };
}

/** A new clause's address: clause-2, clause-3 … not used yet. */
export function freeClauseId(clauses: readonly Clause[]) {
  let n = clauses.length + 1;
  while (clauses.some(({ id }) => id === `clause-${n}`)) n += 1;
  return `clause-${n}`;
}
export const blankPolicy = (locale: PolicyLocale, title: string): PolicyText => locale === 'ko'
  ? { title, description: '소개를 적어 주세요.', summary: ['핵심 내용을 적어 주세요.'], clauses: [{ id: 'purpose', title: '목적', body: ['내용을 적어 주세요.'] }] }
  : locale === 'ja' ? { title, description: '紹介文を書いてください。', summary: ['要点を書いてください。'], clauses: [{ id: 'purpose', title: '目的', body: ['内容を書いてください。'] }] }
  : { title, description: 'Describe this policy.', summary: ['Add the key point.'], clauses: [{ id: 'purpose', title: 'Purpose', body: ['Write the text here.'] }] };
const template = new Set(policyLocales.flatMap((locale) => { const page = blankPolicy(locale, ''); return [page.description, ...page.summary, ...page.clauses.flatMap((clause) => clause.body as string[])]; }));
/** Lines of the blank page that nobody has replaced yet. A text that still has one can be saved as a draft, never published. */
export const unwritten = (content: PolicyText): boolean => policyTexts(content).some((line) => template.has(line.trim()));
export const policyNames: Record<DocumentSlug, string> = { legal: '일본 특정상거래법 표시', terms: '이용약관', privacy: '개인정보 처리방침', refund: '환불 정책', license: '이용 라이선스' };
