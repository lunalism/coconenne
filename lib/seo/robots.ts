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
import { publicMedia } from './image-path.ts';
import { canonicalOrigin } from './policy.ts';

/**
 * Crawler registry, verified against each operator's documentation on 2026-12-31 (docs/SEO.md §Crawlers lists the
 * sources). `purpose` is what the operator says the agent is for; mixed-purpose agents are labelled as such and are
 * never blocked as "training" crawlers, because that would also remove the site from that search engine.
 */
export type CrawlerPurpose = 'search' | 'search+ai' | 'ai-search' | 'user-fetch' | 'training' | 'training-token';
export const crawlers: readonly { agent: string; operator: string; purpose: CrawlerPurpose; note: string }[] = [
  { agent: 'Googlebot', operator: 'Google', purpose: 'search+ai', note: 'Google 검색과 AI 개요, AI 모드. 막으면 Google 검색에서 빠집니다.' },
  { agent: 'Google-Extended', operator: 'Google', purpose: 'training-token', note: '수집기가 아니라 표시입니다. Gemini 학습과 Gemini 앱 답변의 근거 사용을 함께 정합니다. Google 검색과 AI 개요에는 영향이 없습니다.' },
  { agent: 'Bingbot', operator: 'Microsoft', purpose: 'search+ai', note: 'Bing 검색과 Copilot 답변. 막으면 둘 다에서 빠집니다.' },
  { agent: 'Yeti', operator: 'Naver', purpose: 'search', note: '네이버 검색. AI 브리핑만 따로 정하는 공식 방법은 찾지 못했습니다.' },
  { agent: 'Daum', operator: 'Kakao', purpose: 'search', note: 'Daum 웹 검색.' },
  { agent: 'DuckDuckBot', operator: 'DuckDuckGo', purpose: 'search', note: 'DuckDuckGo 검색.' },
  { agent: 'Applebot', operator: 'Apple', purpose: 'search+ai', note: 'Siri, Spotlight, Safari의 검색. 학습 사용은 Applebot-Extended로 따로 정합니다.' },
  { agent: 'Applebot-Extended', operator: 'Apple', purpose: 'training-token', note: '수집기가 아니라 표시입니다. Apple 모델 학습 사용만 정합니다.' },
  { agent: 'OAI-SearchBot', operator: 'OpenAI', purpose: 'ai-search', note: 'ChatGPT 검색 결과. 학습에 쓰지 않습니다.' },
  { agent: 'ChatGPT-User', operator: 'OpenAI', purpose: 'user-fetch', note: '이용자가 요청한 페이지를 엽니다. robots.txt를 따르지 않을 수 있습니다.' },
  { agent: 'GPTBot', operator: 'OpenAI', purpose: 'training', note: 'OpenAI 모델 학습용 수집.' },
  { agent: 'Claude-SearchBot', operator: 'Anthropic', purpose: 'ai-search', note: 'Claude 검색 결과의 품질.' },
  { agent: 'Claude-User', operator: 'Anthropic', purpose: 'user-fetch', note: '이용자가 요청한 페이지를 엽니다.' },
  { agent: 'ClaudeBot', operator: 'Anthropic', purpose: 'training', note: 'Anthropic 모델 학습용 수집.' },
  { agent: 'PerplexityBot', operator: 'Perplexity', purpose: 'ai-search', note: 'Perplexity 검색 결과. 학습에 쓰지 않는다고 밝힙니다.' },
  { agent: 'Perplexity-User', operator: 'Perplexity', purpose: 'user-fetch', note: '이용자가 요청한 페이지를 엽니다. 대체로 robots.txt를 따르지 않습니다.' },
  { agent: 'DuckAssistBot', operator: 'DuckDuckGo', purpose: 'ai-search', note: '출처를 붙인 AI 답변. 학습에 쓰지 않습니다.' },
  { agent: 'Amzn-SearchBot', operator: 'Amazon', purpose: 'ai-search', note: 'Alexa 등 Amazon 검색. 학습에 쓰지 않습니다.' },
  { agent: 'Amazonbot', operator: 'Amazon', purpose: 'training', note: '서비스 개선용이며 AI 모델 학습에 쓸 수 있다고 밝힙니다.' },
  { agent: 'meta-webindexer', operator: 'Meta', purpose: 'ai-search', note: 'Meta AI의 검색과 출처 링크.' },
  { agent: 'meta-externalagent', operator: 'Meta', purpose: 'training', note: 'Meta 모델 학습과 색인용 수집.' },
  { agent: 'facebookexternalhit', operator: 'Meta', purpose: 'user-fetch', note: '공유 카드 미리보기. 막지 않습니다.' },
  { agent: 'MistralAI-Index', operator: 'Mistral', purpose: 'ai-search', note: 'Mistral 검색용 색인. 학습에 쓰지 않습니다.' },
  { agent: 'MistralAI-Training', operator: 'Mistral', purpose: 'training', note: 'Mistral 모델 학습용 수집.' },
  { agent: 'CCBot', operator: 'Common Crawl', purpose: 'training', note: '공개 웹 보관소이며 AI 학습 자료로 널리 쓰입니다.' },
  { agent: 'Bytespider', operator: 'ByteDance', purpose: 'training', note: '공식 안내를 찾지 못했습니다. robots.txt를 따르는지도 확인되지 않아 막는 표시만 해 둡니다.' },
  { agent: '__usage_ai-training', operator: 'Microsoft, Google', purpose: 'training-token', note: '여러 회사가 함께 쓰는 학습 거부 표시입니다. Microsoft는 2027년 2월 1일부터, Google은 2027년 초부터 따른다고 밝혔습니다.' },
];

/** What Studio decides about AI crawlers (lib/seo/settings.ts). Each answer is one group that keeps its agents out of the whole site. */
export type CrawlerPolicy = { ai_search: boolean; ai_training: boolean; google_extended: boolean };
/** Google-Extended has a switch of its own: refusing it also takes the site out of the answers Gemini grounds on Google Search. */
export const trainingAgents = crawlers.filter((crawler) => (crawler.purpose === 'training' || crawler.purpose === 'training-token') && crawler.agent !== 'Google-Extended').map((crawler) => crawler.agent);
export const aiSearchAgents = crawlers.filter((crawler) => crawler.purpose === 'ai-search').map((crawler) => crawler.agent);
export const refusedAgents = (policy: CrawlerPolicy): string[] => [...(policy.ai_search ? [] : aiSearchAgents), ...(policy.ai_training ? [] : trainingAgents), ...(policy.google_extended ? [] : ['Google-Extended'])];

/** The diary filters: hundreds of views of one list that /diaries shows whole. Not worth a crawler's visit, nor ours. */
const filteredViews = ['duration', 'format', 'year', 'colour'].map((key) => `/*?*${key}=`);
/** Sections no crawler needs (all behind sign-in or server-only). Listed for every storefront language prefix. */
const privateSections = ['/studio', '/account', '/checkout', '/library', '/orders', '/demo'];
export function privatePaths(): string[] {
  const prefixed = locales.filter((code) => code !== defaultLocale).flatMap((code) => privateSections.map((section) => `/${code}${section}`));
  return ['/api/', '/auth/', ...privateSections, ...prefixed, ...filteredViews];
}

export type RobotsRule = { userAgent: string | string[]; allow?: string | string[]; disallow?: string | string[] };
export type RobotsFile = { rules: RobotsRule[]; sitemap?: string; host?: string };

/** The file as it is served, for Studio's preview (Next.js writes the same lines from robotsFile). */
export const robotsText = ({ rules, sitemap }: RobotsFile): string => [...rules.map((rule) => [[rule.userAgent].flat().map((agent) => `User-Agent: ${agent}`),
  [rule.allow ?? []].flat().map((path) => `Allow: ${path}`), [rule.disallow ?? []].flat().map((path) => `Disallow: ${path}`)].flat().join('\n')), ...(sitemap ? [`Sitemap: ${sitemap}`] : [])].join('\n\n') + '\n';

/**
 * The robots.txt content (Next.js MetadataRoute.Robots shape). An agent with a group of its own reads only that group, so
 * nobody is named who should follow the common rules: an allowed crawler is one that is not mentioned.
 */
export function robotsFile(mode: IndexingMode, policy: CrawlerPolicy): RobotsFile {
  // While search is open, the pictures of public pages are too; everything else under /api/ stays shut (the longer rule counts).
  const allow = indexingOn(mode) ? ['/', publicMedia] : '/', rules: RobotsRule[] = [{ userAgent: '*', allow, disallow: privatePaths() }], refused = refusedAgents(policy);
  // Google reads the shared training mark as a refusal of Google-Extended unless that is named itself, so an allowed one is named.
  if (policy.google_extended && !policy.ai_training) rules.push({ userAgent: 'Google-Extended', allow, disallow: privatePaths() });
  if (refused.length) rules.push({ userAgent: refused, disallow: '/' });
  return indexingOn(mode) ? { rules, sitemap: `${canonicalOrigin}/sitemap.xml` } : { rules };
}
