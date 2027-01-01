// Texts managed in Studio, over the texts the site was built with. Pure module (relative imports, node --test).
//
// A stored version holds only what differs from the built-in text. So nothing changes on a page until something is published,
// a page still has its approved texts when the database is silent, and “기본값으로” in Studio is simply leaving a field out.
import type { Locale } from '../i18n/config.ts';

export const contentKinds = ['home', 'site', 'project', 'product', 'series', 'edition', 'colour', 'category', 'collection', 'item', 'pdf'] as const;
export type ContentKind = (typeof contentKinds)[number];
/** Goods registered in Studio alone (migration 37, lib/goods). */
export const goodsKinds = ['category', 'collection', 'item', 'pdf'] as const satisfies readonly ContentKind[];
export type GoodsKind = (typeof goodsKinds)[number];
export const isGoodsKind = (value: unknown): value is GoodsKind => goodsKinds.includes(value as GoodsKind);
export const isContentKind = (value: unknown): value is ContentKind => contentKinds.includes(value as ContentKind);

export type Value = string | readonly string[] | number | boolean | null;
export type Fields = Readonly<Record<string, Value>>;
export type Content = { shared: Fields; ko: Fields; en?: Fields; ja?: Fields; checked?: Fields };
export const contentLocales = ['ko', 'en', 'ja'] as const satisfies readonly Locale[];
export const blankContent: Content = { shared: {}, ko: {}, en: {}, ja: {}, checked: {} };

/** One entry of public.content_public. `shown` false: a part of the site that is hidden now; nothing else is known of it. */
export type PublicRow = { key: string; shown: boolean; version?: number | null; content?: Content | null; sort?: number | null; on_home?: boolean; on_list?: boolean };

export type FieldKind = 'text' | 'long' | 'lines' | 'pairs' | 'url' | 'urls' | 'image' | 'images' | 'video' | 'select' | 'switch' | 'date' | 'number' /** Cents; written in dollars. */ | 'money' | 'order'
  /** One of the entries the Studio page offers (a series, a category): the key is stored. */ | 'choice'
  /** The pictures of an edition's inside pages; its page numbers and captions (`aside`) are written beside them (components/studio-pages.tsx). */ | 'pages' | 'aside';
export type Field = { key: string; label: string; kind: FieldKind; group: string; shared?: boolean; /** A record for the operator alone: kept in `checked`, the part that public.content_public never sends. Always shared. */ inner?: boolean; max?: number; hint?: string; required?: boolean;
  options?: readonly { value: string; label: string }[] };

export type Part = 'shared' | 'checked' | Locale;
/** Where a field is stored: once for all languages, once per language, or in the part no visitor can read. */
export const partsOf = (field: Field): readonly Part[] => (field.inner ? ['checked'] : field.shared ? ['shared'] : contentLocales);

const same = (a: Value | undefined, b: Value | undefined) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const empty = (value: Value | undefined) => value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);

/** What a page shows in one language: the built-in text, with the published fields over it. A required field is never blank. */
export function resolve(fields: readonly Field[], base: Content, own: Content | null | undefined, locale: Locale): Record<string, Value> {
  const out: Record<string, Value> = {};
  for (const field of fields) {
    const part = field.inner ? 'checked' : field.shared ? 'shared' : locale, stored = own?.[part]?.[field.key], built = base[part]?.[field.key] ?? null;
    out[field.key] = stored === undefined || stored === null || (field.required && empty(stored)) ? built : stored;
  }
  return out;
}
/** Only what an operator changed: undefined where the built-in text stands. */
export const changedOnly = (own: Content | null | undefined, locale: Locale): Fields => ({ ...own?.shared, ...own?.[locale] });

/** What is stored: known fields only, in their own shape, without those that equal the built-in text. */
export function sparse(fields: readonly Field[], base: Content, full: Content): Content {
  const marks = Object.fromEntries((['en', 'ja'] as const).flatMap((name) => (full.checked?.[name] ? [[name, full.checked[name]]] : [])));
  const out: Record<string, Record<string, Value>> = { shared: {}, ko: {}, en: {}, ja: {}, checked: marks };
  for (const field of fields) for (const part of partsOf(field)) {
    const value = full[part]?.[field.key];
    if (value === undefined || value === null || same(value, base[part]?.[field.key]) || (empty(value) && empty(base[part]?.[field.key]))) continue;
    out[part][field.key] = value;
  }
  return out as Content;
}

/** A short name for a text (FNV-1a), to see whether it is still the one somebody looked at. Not for security. */
export function mark(value: unknown): string {
  let hash = 0x811c9dc5;
  for (const char of JSON.stringify(value) ?? '') hash = Math.imul(hash ^ char.codePointAt(0)!, 0x01000193) >>> 0;
  return hash.toString(36);
}
const koreanMark = (fields: readonly Field[], base: Content, own: Content | null | undefined) => {
  const words = fields.filter((field) => !field.shared), text = resolve(fields, base, own, 'ko');
  return mark(words.map((field) => (empty(text[field.key]) ? null : text[field.key])));
};
/** The Korean text changed after this translation was last looked at. */
export function needsReview(fields: readonly Field[], base: Content, own: Content | null | undefined, locale: 'en' | 'ja'): boolean {
  const seen = own?.checked?.[locale];
  return koreanMark(fields, base, own) !== (typeof seen === 'string' && seen ? seen : koreanMark(fields, base, null));
}
export const reviewed = (fields: readonly Field[], base: Content, own: Content, locale: 'en' | 'ja'): Content =>
  ({ ...own, checked: { ...own.checked, [locale]: koreanMark(fields, base, own) } });

const urlOk = /^(\/([A-Za-z0-9][A-Za-z0-9._~/-]*)?(#[A-Za-z0-9_-]+)?|https:\/\/[A-Za-z0-9.-]+\.[A-Za-z]{2,}(\/[A-Za-z0-9._~/?&=%#+@:,;!*()$'-]*)?|mailto:[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+)$/;
const control = /[\u0000-\u0009\u000b-\u001f\u007f\u200e\u200f\u2028-\u202e\u2060-\u2064\ufeff]/;
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const day = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text));
const limits: Partial<Record<FieldKind, number>> = { text: 200, long: 4000, lines: 600, pairs: 800, url: 500, urls: 500 };

/** Why a value cannot be saved, in the operator's words; null when it can. SQL checks the same again (private.content_ok). */
export function problem(field: Field, value: Value | undefined): string | null {
  if (empty(value)) return null;
  const list = Array.isArray(value) ? value as readonly string[] : null, max = field.max ?? limits[field.kind] ?? 200;
  const text = (item: unknown) => typeof item !== 'string' ? '글자로 입력해 주세요.' : control.test(item) ? '보이지 않는 특수 문자가 들어 있습니다. 다시 입력해 주세요.' : item.length > max ? `${max}자까지 쓸 수 있습니다. 지금 ${item.length}자입니다.` : null;
  switch (field.kind) {
    case 'text': return text(value) ?? (String(value).includes('\n') ? '줄을 바꾸지 않고 한 줄로 써 주세요.' : null);
    case 'long': return text(value);
    case 'choice': return typeof value === 'string' && /^[a-z0-9][a-z0-9_-]{0,79}$/.test(value) ? null : '목록에서 골라 주세요.';
    case 'lines': case 'pairs': case 'order': case 'urls': case 'images': case 'pages': case 'aside':
      if (!list || list.length > 60) return '항목은 60개까지입니다.';
      for (const item of list) {
        const wrong = text(item) ?? ((field.kind === 'images' || field.kind === 'pages') && !uuid.test(item) ? '없는 파일입니다.' : field.kind === 'urls' && !urlOk.test(item) ? 'https:// 로 시작하는 주소를 써 주세요.'
          : field.kind === 'pairs' && !/^[^|]+\|[^|]+$/.test(item) ? '제목과 설명을 모두 써 주세요. ‘|’ 글자는 쓸 수 없습니다.' : null);
        if (wrong) return wrong;
      }
      return field.kind === 'order' && list.some((item) => !field.options?.some((option) => option.value === item)) ? '없는 항목입니다.' : null;
    case 'url': return typeof value === 'string' && value.length <= max && urlOk.test(value) ? null : 'https:// 로 시작하는 주소나, 이 사이트의 / 로 시작하는 주소를 써 주세요.';
    case 'image': case 'video': return typeof value === 'string' && uuid.test(value) ? null : '없는 파일입니다.';
    case 'select': return field.options?.some((option) => option.value === value) ? null : '목록에서 골라 주세요.';
    case 'switch': return typeof value === 'boolean' ? null : '켜거나 꺼 주세요.';
    case 'date': return typeof value === 'string' && day(value) ? null : '날짜를 골라 주세요.';
    case 'number': case 'money': return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100000 ? null : '0 이상의 숫자를 써 주세요.';
  }
}
export type Problem = { part: Part; key: string; label: string; text: string };
export function problems(fields: readonly Field[], full: Content): Problem[] {
  return fields.flatMap((field) => partsOf(field).flatMap((part) => {
    const text = problem(field, full[part]?.[field.key]);
    return text ? [{ part, key: field.key, label: field.label, text }] : [];
  }));
}
/** A content object from a browser, reduced to known fields. Null when it is not one at all. */
export function parseContent(fields: readonly Field[], raw: unknown): Content | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const source = raw as Record<string, unknown>, out: Record<string, Record<string, Value>> = { shared: {}, ko: {}, en: {}, ja: {}, checked: {} };
  for (const part of Object.keys(out)) {
    const body = source[part];
    if (body === undefined) continue;
    if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;
    for (const [key, value] of Object.entries(body)) {
      if (part === 'checked' && (key === 'en' || key === 'ja')) { if (typeof value === 'string' && /^[a-z0-9]{1,12}$/.test(value)) out.checked[key] = value; continue; }
      const field = fields.find((item) => item.key === key && partsOf(item).includes(part as Part));
      if (field) out[part][key] = value as Value;
    }
  }
  return out as Content;
}
/** Differences between two versions, for “비교”. */
export const compare = (fields: readonly Field[], before: Content, after: Content) =>
  fields.flatMap((field) => partsOf(field).flatMap((part) => {
    const old = before[part]?.[field.key], next = after[part]?.[field.key];
    return same(old, next) || (empty(old) && empty(next)) ? [] : [{ part, field, before: old ?? null, after: next ?? null }];
  }));
export const pair = (line: string): [string, string] => { const at = line.indexOf('|'); return at < 0 ? [line.trim(), ''] : [line.slice(0, at).trim(), line.slice(at + 1).trim()]; };
export const str = (value: Value | undefined): string => (typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '');
export const list = (value: Value | undefined): readonly string[] => (Array.isArray(value) ? value as readonly string[] : []);
