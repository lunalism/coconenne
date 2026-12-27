// robots.txt (SEO Phase 2, DEC-087). Pure module: relative imports only.
//
// robots.txt is a crawling request, not access control: everything private is protected by sign-in, MFA, RLS and
// signed URLs whatever this file says. It only keeps well-behaved crawlers out of pages that are useless to them.
//
// Public pages stay crawlable even while indexing is off, so crawlers can read their `noindex` (a page blocked here
// could still be indexed from links, without its noindex ever being seen; Google Search Central, robots meta tag).
// No sitemap is advertised until indexing is on (sitemaps answer 404 until then).
import { locales, defaultLocale } from '../i18n/config.ts';
import { indexingOn, type IndexingMode } from './indexing.ts';
import { canonicalOrigin } from './policy.ts';

/**
 * Crawler registry, verified against each operator's documentation on 2026-12-16 (docs/SEO.md §Crawlers lists the
 * sources). `purpose` is what the operator says the agent is for; mixed-purpose agents are labelled as such and are
 * never blocked as "training" crawlers, because that would also remove the site from that search engine.
 */
export type CrawlerPurpose = 'search' | 'search+ai' | 'ai-search' | 'user-fetch' | 'training' | 'training-token';
export const crawlers: readonly { agent: string; operator: string; purpose: CrawlerPurpose; note: string }[] = [
  { agent: 'Googlebot', operator: 'Google', purpose: 'search+ai', note: 'Search, including AI Overviews and AI Mode; blocking it removes the site from Google Search.' },
  { agent: 'Google-Extended', operator: 'Google', purpose: 'training-token', note: 'Not a crawler: a robots.txt token controlling use for Gemini training and grounding. Does not affect Search or AI Overviews.' },
  { agent: 'Bingbot', operator: 'Microsoft', purpose: 'search+ai', note: 'Bing index, which also feeds Copilot answers and grounding; blocking it removes the site from Bing and Copilot.' },
  { agent: 'Yeti', operator: 'Naver', purpose: 'search', note: 'Naver Search.' },
  { agent: 'Applebot', operator: 'Apple', purpose: 'search+ai', note: 'Search features in Siri, Spotlight and Safari; its data may also train Apple models unless Applebot-Extended is disallowed.' },
  { agent: 'Applebot-Extended', operator: 'Apple', purpose: 'training-token', note: 'Not a crawler: controls use of Applebot data for training Apple foundation models.' },
  { agent: 'OAI-SearchBot', operator: 'OpenAI', purpose: 'ai-search', note: 'ChatGPT search results; not used for training.' },
  { agent: 'ChatGPT-User', operator: 'OpenAI', purpose: 'user-fetch', note: 'Fetches a page a ChatGPT user asked for; robots.txt rules may not apply to user-initiated requests.' },
  { agent: 'GPTBot', operator: 'OpenAI', purpose: 'training', note: 'Collects data for training OpenAI models.' },
  { agent: 'Claude-SearchBot', operator: 'Anthropic', purpose: 'ai-search', note: 'Improves search results in Claude.' },
  { agent: 'Claude-User', operator: 'Anthropic', purpose: 'user-fetch', note: 'Fetches a page a Claude user asked for.' },
  { agent: 'ClaudeBot', operator: 'Anthropic', purpose: 'training', note: 'Collects public web data that may be used for training Anthropic models.' },
  { agent: 'PerplexityBot', operator: 'Perplexity', purpose: 'ai-search', note: 'Surfaces and links sites in Perplexity search; Perplexity states it is not used for training foundation models.' },
  { agent: 'Perplexity-User', operator: 'Perplexity', purpose: 'user-fetch', note: 'User-requested fetches; Perplexity states it generally ignores robots.txt for these.' },
  { agent: 'CCBot', operator: 'Common Crawl', purpose: 'training', note: 'Open web archive widely used as AI training data.' },
];

/**
 * Training policy (owner decision S-02, not taken yet). 'unspecified' emits nothing for these agents, which leaves
 * them under the `*` rules exactly as today. 'disallow' adds one group that keeps them out of the whole site.
 */
export type TrainingPolicy = 'unspecified' | 'disallow';
export const trainingPolicy: TrainingPolicy = 'unspecified';
export const trainingAgents = crawlers.filter((crawler) => crawler.purpose === 'training' || crawler.purpose === 'training-token').map((crawler) => crawler.agent);

/** Sections no crawler needs (all behind sign-in or server-only). Listed for every storefront language prefix. */
const privateSections = ['/studio', '/account', '/checkout', '/library', '/orders', '/demo'];
export function privatePaths(): string[] {
  const prefixed = locales.filter((code) => code !== defaultLocale).flatMap((code) => privateSections.map((section) => `/${code}${section}`));
  return ['/api/', '/auth/', ...privateSections, ...prefixed];
}

export type RobotsRule = { userAgent: string | string[]; allow?: string | string[]; disallow?: string | string[] };
export type RobotsFile = { rules: RobotsRule[]; sitemap?: string; host?: string };

/** The robots.txt content (Next.js MetadataRoute.Robots shape). */
export function robotsFile(mode: IndexingMode, training: TrainingPolicy = trainingPolicy): RobotsFile {
  const rules: RobotsRule[] = [{ userAgent: '*', allow: '/', disallow: privatePaths() }];
  if (training === 'disallow') rules.push({ userAgent: trainingAgents, disallow: '/' });
  return indexingOn(mode) ? { rules, sitemap: `${canonicalOrigin}/sitemap.xml` } : { rules };
}
