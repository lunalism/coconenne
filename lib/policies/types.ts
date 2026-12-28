// Shapes of the policy pages (terms, privacy, refund, licence). Pure module: relative imports only.
export const policySlugs = ['terms', 'privacy', 'refund', 'license'] as const;
export type PolicySlug = (typeof policySlugs)[number];
/** What Studio keeps versions of: the four policies and 特定商取引法に基づく表記, which exists in Japanese only (migration 30). */
export type DocumentSlug = PolicySlug | 'legal';
/** Languages the policies are written in. The Korean text decides; English and Japanese are translations of it. */
export const policyLocales = ['ko', 'en', 'ja'] as const;
export const policyLanguage: Record<PolicyLocale, string> = { ko: '한국어', en: '영어', ja: '일본어' };
export type PolicyLocale = (typeof policyLocales)[number];

export type SellerPart = 'identity' | 'contact' | 'privacy';

/**
 * One block of a clause. A string is a paragraph; `[label](/path)` inside any text is a link (site paths, https and #anchors),
 * `**text**` is bold and `{{support.phone}}` prints a saved detail (lib/policies/content.ts). `note` is an information box.
 * `seller` prints the details saved in Studio → 판매자·고객지원, so no business detail is copied into these files.
 */
export type Block =
  | string
  | { list: readonly string[] }
  | { steps: readonly string[] }
  | { heading: string }
  | { note: string }
  | { head: readonly string[]; rows: readonly (readonly string[])[]; label: string }
  | { seller: SellerPart };

export type Clause = { id: string; title: string; body: readonly Block[] };
export type PolicyText = { title: string; description: string; summary: readonly string[]; clauses: readonly Clause[] };

/** How products are sold: on outside stores, or by this site itself (COCONENNE Commerce). */
export type PolicyMode = 'external' | 'commerce';

export type PolicyVersion = {
  /** Unique within its policy, never reused. */
  version: string;
  /** draft: a review copy, never shown on the real site. published: approved by the owner. */
  status: 'draft' | 'published';
  /** Which way of selling a draft was written for. Without it, the draft fits both. Published versions ignore it. */
  mode?: PolicyMode;
  /** The day it applies from (YYYY-MM-DD, Seoul). Null until the owner sets the real publication day. */
  effective: string | null;
  modified: string;
  /** Japanese exists for outside sales only (lib/policies/ja.ts); the older direct-sale texts were never translated. */
  change: Record<'ko' | 'en', string> & { ja?: string };
  text: Record<'ko' | 'en', PolicyText> & { ja?: PolicyText };
};
