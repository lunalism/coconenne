// The text of an app's document: its inserts, and what Studio checks before saving (private.app_content_ok checks again).
// Pure module: relative imports only.
import { blockTexts, contentProblems, policyTexts, type ContentProblem } from '../policies/content.ts';
import type { Block } from '../policies/types.ts';
import type { AppInfo, AppText } from './types.ts';

export const appTokens = {
  'app.name': { label: '앱 이름' }, 'app.version': { label: '현재 버전' }, 'app.min_os': { label: '최소 OS 버전' }, 'app.platform': { label: '기기' }, 'app.email': { label: '문의 이메일' },
} as const;
export type AppToken = keyof typeof appTokens;
const tokens = /\{\{(app\.(?:name|version|min_os|platform|email))\}\}/g;

const values = (info: AppInfo): Record<AppToken, string> => ({ 'app.name': info.name, 'app.version': info.version, 'app.min_os': info.min_os, 'app.platform': info.platform, 'app.email': `[${info.email}](mailto:${info.email})` });
const map = (text: AppText, change: (line: string) => string): AppText => {
  const block = (item: Block): Block => typeof item === 'string' ? change(item) : 'list' in item ? { list: item.list.map(change) } : 'steps' in item ? { steps: item.steps.map(change) }
    : 'heading' in item ? { heading: change(item.heading) } : 'note' in item ? { note: change(item.note) } : 'rows' in item ? { label: change(item.label), head: item.head.map(change), rows: item.rows.map((row) => row.map(change)) } : item;
  return { title: change(text.title), description: change(text.description), summary: text.summary.map(change), clauses: text.clauses.map((clause) => ({ id: clause.id, title: change(clause.title), body: clause.body.map(block) })) };
};
/** The text as visitors read it. Every fact was checked when it was saved, so nothing in it can form a link of its own. */
export const filled = (text: AppText, info: AppInfo): AppText => { const now = values(info); return map(text, (line) => line.replace(tokens, (_, token: AppToken) => now[token])); };

/** Why a text cannot be saved. An insert or block that belongs to the site's policies is refused here. */
export function appProblems(text: AppText): ContentProblem[] {
  const seller: ContentProblem[] = text.clauses.flatMap((clause) => clause.body.flatMap((item, block) => (typeof item === 'object' && 'seller' in item ? [{ clause: clause.id, block, text: `${block + 1}번째 내용: 사업자 정보는 앱 문서에 넣을 수 없습니다.` }] : [])));
  return [...contentProblems(map(text, (line) => line.replace(tokens, 'app').replace(/\{\{(?!app\.)/g, '{{app.'))), ...seller];
}

/** Questions and answers of a support page (the clause “faq”), as plain text for structured data. */
export function questions(text: AppText): { q: string; a: string }[] {
  const out: { q: string; a: string }[] = [];
  for (const item of text.clauses.find(({ id }) => id === 'faq')?.body ?? []) {
    if (typeof item === 'object' && 'heading' in item) out.push({ q: plain(item.heading), a: '' });
    else if (out.length) { const last = out[out.length - 1]; last.a = [last.a, ...blockTexts(item).map(plain)].filter(Boolean).join(' '); }
  }
  return out.filter(({ a }) => a);
}
export const plain = (line: string) => line.replace(/\[([^\]]+)\]\([^)\s]+\)/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1');
export const appLinks = (text: AppText) => policyTexts(text).flatMap((line) => [...line.matchAll(/\]\(([^)]+)\)/g)].map(([, href]) => href));
