import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ContentMark } from '@/components/content-mark';
import { OwnVideo, posterOf } from '@/components/own-video';
import { Works } from '@/components/portfolio/works';
import { list, str, type Value } from '@/lib/content/content';
import { altOf, mediaFiles, srcSet } from '@/lib/content/media';
import { mediaPath } from '@/lib/content/media-path';
import { projectViews, type ProjectView } from '@/lib/content/server';
import { localePath, localeSettings, locales, type Locale } from '@/lib/i18n/config';
import { currentLocale } from '@/lib/i18n/server';
import { webPage } from '@/lib/seo/jsonld';
import { pageMetadata } from '@/lib/seo/metadata';
import { absoluteUrl } from '@/lib/seo/policy';
import { StructuredData } from '@/lib/seo/structured-data';
import s from '@/app/portfolio.module.css';

type Params = { params: Promise<{ slug: string }> };
const words: Record<Locale, { all: string; stack: string; started: string; released: string; version: string; update: string; screens: string; links: string; site: string; video: string }> = {
  ko: { all: '프로젝트 모두 보기', stack: '만드는 데 쓴 것', started: '시작', released: '출시', version: '버전', update: '업데이트', screens: '화면', links: '링크', site: '공식 홈페이지', video: '영상 보기' },
  en: { all: 'See all projects', stack: 'Made with', started: 'Started', released: 'Released', version: 'Version', update: 'What’s new', screens: 'Screens', links: 'Links', site: 'Website', video: 'Watch the video' },
  ja: { all: 'すべてのプロジェクト', stack: '使っているもの', started: '開始', released: '公開', version: 'バージョン', update: 'アップデート', screens: '画面', links: 'リンク', site: '公式サイト', video: '動画を見る' },
};

/** A project page exists only for a published project whose page is switched on; everything else is the ordinary 404. */
async function find(slug: string, locale: Locale): Promise<ProjectView | null> {
  return (await projectViews(locale)).find((item) => item.slug === slug && item.href === `/projects/${slug}`) ?? null;
}
const page = async (slug: string) => ({ kind: 'project' as const, slug, locales: (await Promise.all(locales.map(async (locale) => ((await find(slug, locale)) ? [locale] : [])))).flat() });

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params, locale = await currentLocale(), item = await find(slug, locale);
  if (!item) return {};
  const v = item.fields as Record<string, Value>, found = await pageMetadata({ page: await page(slug), title: str(v.meta_title) || item.name, description: str(v.meta_description) || item.text, card: `home-${locale}` });
  const share = str(v.share_media), picture = share ? (await mediaFiles(share)).get(share) : undefined;
  if (!picture) return found;
  const images = [{ url: absoluteUrl(mediaPath(picture.id)), width: picture.width, height: picture.height, alt: altOf(picture, locale) || item.name }];
  return { ...found, openGraph: { ...found.openGraph, images }, twitter: { ...found.twitter, images } };
}

const date = (value: string, locale: Locale) => new Intl.DateTimeFormat(localeSettings[locale].htmlLang, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`));

export default async function Project({ params }: Params) {
  const { slug } = await params, locale = await currentLocale(), item = await find(slug, locale);
  if (!item) notFound();
  const v = item.fields as Record<string, Value>, t = words[locale], gallery = list(v.gallery_media), film = str(v.video_media), cover = str(v.cover_media);
  const files = await mediaFiles([...gallery, film, film && cover].filter(Boolean).join(',')), video = files.get(film), poster = files.get(cover);
  const facts = ([[t.stack, list(v.stack).join(', ')], [t.started, str(v.started_on) && date(str(v.started_on), locale)], [t.released, str(v.released_on) && date(str(v.released_on), locale)], [t.version, str(v.current_version)]] as const).filter(([, text]) => text);
  const links = [['App Store', str(v.app_store_url)], ['Google Play', str(v.play_url)], ['GitHub', str(v.github_url)], [t.site, str(v.website_url)], [t.video, str(v.video_url)], ...list(v.more_names).map((name, n) => [name, list(v.more_url)[n] ?? ''])].filter(([, url]) => url);
  const detail = list(v.detail), update = str(v.update_note);
  return <div className={s.root} data-portfolio data-project-page={item.key}>
    <StructuredData page={await page(slug)} nodes={({ canonical, language }) => [webPage({ canonical, name: item.name, description: item.text, language })]} />
    <div className={`${s.wrap} ${s.page} ${s.project}`}>
      <div className={s.sectionHead}><h1>{item.name}</h1><p><Link className={s.link} href={localePath(locale, '/projects')}>{t.all}</Link></p></div>
      <Works locale={locale} show={[{ ...item, href: null }]} all />
      {detail.length > 0 && <div className={s.projectText}>{detail.map((text, n) => <p key={n}>{text}</p>)}</div>}
      {video && <OwnVideo video={video} poster={posterOf(poster)} name={item.name} locale={locale} className={s.projectVideo} />}
      {gallery.some((id) => files.has(id)) && <section aria-labelledby="screens"><h2 id="screens">{t.screens}</h2><ul className={s.projectShots}>{gallery.flatMap((id) => { const file = files.get(id); return file ? [<li key={id}>
        <img src={mediaPath(id, file.sizes.at(-1) ?? 'original')} srcSet={srcSet(file) || undefined} sizes="(max-width: 860px) 60vw, 320px" width={file.width} height={file.height} alt={altOf(file, locale)} loading="lazy" decoding="async" /></li>] : []; })}</ul></section>}
      {update && <section className={s.projectText} aria-labelledby="update"><h2 id="update">{t.update}</h2><p>{update}</p></section>}
      {facts.length > 0 && <dl className={s.projectFacts}>{facts.map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}</dl>}
      {links.length > 0 && <section aria-labelledby="links"><h2 id="links">{t.links}</h2><ul className={s.projectLinks}>{links.map(([name, url]) => <li key={name + url}><a className={s.link} href={url} {...(url.startsWith('/') ? {} : { target: '_blank', rel: 'noopener' })}>{name}</a></li>)}</ul></section>}
    </div>
    <ContentMark kinds={['project']} />
  </div>;
}
