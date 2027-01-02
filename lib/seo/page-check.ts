// Reads finished pages as a search engine gets them and says what is wrong. Pure module: Studio runs it in the operator's browser
// (components/studio-search-check.tsx), the tests run it over every page of the sitemaps.
import { publicMedia } from './image-path.ts';

export type CheckKind = 'page' | 'canonical' | 'languages' | 'data' | 'image' | 'text';
export const checkKinds: Record<CheckKind, string> = { page: '페이지 응답', canonical: 'canonical', languages: '언어 연결', data: '구조화 데이터', image: '이미지 주소', text: '제목과 설명' };
export type Problem = { path: string; kind: CheckKind; text: string };
type Node = Record<string, unknown>;
export type PageFacts = { path: string; status: number; title: string; description: string; robots: string; canonical: string[]; lang: string; languages: Record<string, string>; og: Record<string, string>; images: string[]; data: Node[] | null; inner: boolean };

const plain = (text = '') => text.replaceAll('&quot;', '"').replaceAll('&#x27;', "'").replaceAll('&#39;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
const attributes = (tag: string) => Object.fromEntries([...tag.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, name, value]) => [name.toLowerCase(), plain(value)]));
const bare = (url: string) => url.replace(/\/$/, '');
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]);
const isA = (node: Node, name: string) => list(node['@type']).includes(name);

export function readPage(path: string, status: number, html: string): PageFacts {
  const metas = [...html.matchAll(/<meta [^>]*>/g)].map(([tag]) => attributes(tag)), links = [...html.matchAll(/<link [^>]*>/g)].map(([tag]) => attributes(tag));
  const meta = (name: string) => metas.find((one) => one.name === name || one.property === name)?.content ?? '';
  let data: Node[] | null = [];
  try { data = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(([, text]) => { const one = JSON.parse(text) as Node; return (one['@graph'] as Node[] | undefined) ?? [one]; }); } catch { data = null; }
  const shared = metas.filter((one) => one.property === 'og:image' || one.name === 'twitter:image').map((one) => one.content ?? '');
  const own = (data ?? []).flatMap((node) => [...list(node.image), ...list(node.screenshot), ...list((node.logo as Node | undefined)?.url)]).filter((one): one is string => typeof one === 'string');
  return { path, status, title: plain(/<title>([^<]*)/.exec(html)?.[1]), description: meta('description'), robots: meta('robots'), canonical: links.filter((one) => one.rel === 'canonical').map((one) => one.href ?? ''), lang: /<html [^>]*lang="([^"]*)"/.exec(html)?.[1] ?? '',
    languages: Object.fromEntries(links.filter((one) => one.rel === 'alternate' && one.hreflang).map((one) => [one.hreflang, one.href ?? ''])), og: Object.fromEntries(['og:title', 'og:description', 'og:url', 'twitter:card', 'twitter:title'].map((name) => [name, meta(name)])), images: [...new Set([...shared, ...own])], data, inner: /(?:href|src|content)="[^"]*\/site-cache(?:\/|")/.test(html) };
}

/** Whether a picture address is one a search engine may fetch and keep: whole, of this site, and not behind what robots.txt shuts. */
export function imageProblem(src: string, origin: string): string | null {
  if (/https?:.*https?:/.test(src)) return '주소 두 개가 붙어 있습니다';
  let url: URL; try { url = new URL(src); } catch { return '완전한 주소가 아닙니다'; }
  if (url.protocol !== 'https:') return 'https 주소가 아닙니다';
  if (url.origin !== origin) return '이 사이트의 주소가 아니라서 이미지 검색에 쓰이지 않을 수 있습니다';
  return url.pathname.startsWith('/api/') && !url.pathname.startsWith(publicMedia) ? '검색엔진이 읽을 수 없는 주소입니다' : null;
}

/** What is wrong on the candidate pages, each by itself and between them. `open`: whether search is switched on here. */
export function checkPages(pages: readonly PageFacts[], { origin, open }: { origin: string; open: boolean }): Problem[] {
  const out: Problem[] = [], byUrl = new Map(pages.map((page) => [bare(origin + page.path), page])), seen = new Map<string, string>();
  for (const page of pages) {
    const say = (kind: CheckKind, text: string) => { out.push({ path: page.path, kind, text }); }, self = bare(origin + page.path), language = /^\/(en|ja)(\/|$)/.exec(page.path)?.[1] ?? 'ko';
    if (page.status !== 200) { say('page', `열리지 않습니다 (응답 ${page.status || '없음'})`); continue; }
    if (page.lang !== language) say('page', `페이지 언어가 ${page.lang || '없음'}으로 적혀 있습니다`);
    if (page.inner) say('page', '내부 주소(/site-cache)가 들어 있습니다');
    if (open ? !/^index/.test(page.robots) : !/^noindex/.test(page.robots)) say('page', open ? '검색 후보인데 검색에서 빼 달라고 답합니다' : '검색 노출이 꺼져 있는데 검색에 실어도 된다고 답합니다');
    if (page.canonical.length !== 1) say('canonical', `canonical이 ${page.canonical.length}개입니다`);
    else if (bare(page.canonical[0]) !== self) say('canonical', `다른 주소를 가리킵니다: ${page.canonical[0]}`);
    if (bare(page.og['og:url']) !== self) say('canonical', '공유 주소(og:url)가 다릅니다');
    const others = Object.entries(page.languages);
    if (others.length && (!page.languages[language] || bare(page.languages[language]) !== self)) say('languages', '자기 언어의 주소가 없거나 다릅니다');
    for (const [code, url] of others) { const other = byUrl.get(bare(url)); if (!other) say('languages', `${code} 주소가 검색 후보가 아닙니다: ${url}`); else if (other.status === 200 && JSON.stringify(Object.entries(other.languages).sort()) !== JSON.stringify([...others].sort())) say('languages', `${code} 페이지가 서로를 가리키지 않습니다`); }
    if (others.length && page.languages.ko && page.languages['x-default'] !== page.languages.ko) say('languages', 'x-default가 한국어 주소가 아닙니다');
    for (const [name, value] of [['제목', page.title], ['설명', page.description]]) { const key = `${language} ${name} ${value}`, same = seen.get(key); if (!value) say('text', `${name}이 없습니다`); else if (same) say('text', `${name}이 ${same}와 같습니다`); else seen.set(key, page.path); }
    if (!page.og['og:title'] || !page.og['og:description'] || !page.og['twitter:card'] || !page.og['twitter:title']) say('text', '공유 제목이나 설명이 없습니다');
    if (!page.images.length) say('image', '공유 이미지가 없습니다');
    for (const src of page.images) { const wrong = imageProblem(src, origin); if (wrong) say('image', `${wrong}: ${src}`); }
    if (page.data === null) { say('data', '읽을 수 없는 형식입니다'); continue; }
    if (!page.data.length) say('data', '구조화 데이터가 없습니다');
    const web = page.data.filter((node) => ['WebPage', 'ItemPage', 'CollectionPage', 'ProfilePage'].some((name) => isA(node, name)));
    if (page.data.length && (web.length !== 1 || bare(String(web[0].url)) !== self)) say('data', '페이지 주소가 구조화 데이터와 다릅니다');
    for (const node of page.data.filter((one) => isA(one, 'Product') || isA(one, 'Book'))) {
      for (const [key, name] of [['name', '상품명'], ['description', '설명'], ['url', '주소'], ['image', '이미지']]) if (!node[key]) say('data', `상품의 ${name}이 없습니다`);
      for (const offer of list(node.offers) as Node[]) if (!(Number(offer.price) > 0) || !/^[A-Z]{3}$/.test(String(offer.priceCurrency)) || !/^https:\/\//.test(String(offer.url)) || !offer.seller) say('data', '판매 정보의 가격, 통화, 구매 주소나 판매자가 맞지 않습니다');
    }
  }
  return out;
}
