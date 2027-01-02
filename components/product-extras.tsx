import { ProductVideo } from '@/components/own-video';
import { Ko } from '@/components/ko-text';
import { list, pair, str, type Fields } from '@/lib/content/content';
import { altOf, mediaFiles, srcSet } from '@/lib/content/media';
import { mediaPath } from '@/lib/content/media-path';
import type { Locale } from '@/lib/i18n/config';
import s from '@/app/site.module.css';

const words: Record<Locale, Record<'more' | 'features' | 'audience' | 'usage' | 'contents' | 'spec' | 'pages' | 'preview', string>> = {
  ko: { more: '더 알아보기', features: '특징', audience: '이런 분께 권합니다', usage: '이렇게 사용하세요', contents: '구성', spec: '파일 규격', pages: '{n}쪽', preview: '미리 보기' },
  en: { more: 'More about it', features: 'Features', audience: 'Who it is for', usage: 'How to use it', contents: 'What is inside', spec: 'File', pages: '{n} pages', preview: 'Preview' },
  ja: { more: '詳しく', features: '特長', audience: 'こんな方に', usage: '使い方', contents: '内容', spec: 'ファイル', pages: '全{n}ページ', preview: 'プレビュー' },
};

/**
 * What Studio adds to a product page and the page has no place of its own for. Nothing at all until something is written there.
 * `shown`: parts this page already shows itself (with the change in place).
 */
export async function ProductExtras({ own, locale, shown = [], name, cover }: { own: Fields; locale: Locale; shown?: readonly ('usage' | 'pages')[]; /** What its video is called, and what stands in for it. */ name?: string; cover?: string }) {
  const t = words[locale], files = await mediaFiles(list(own.preview_media).join(','));
  const text = (value: string) => (locale === 'ko' ? <Ko text={value} /> : value);
  const spec = [str(own.spec), typeof own.pages === 'number' && !shown.includes('pages') ? t.pages.replace('{n}', String(own.pages)) : ''].filter(Boolean).join(' · ');
  const section = (id: string, title: string, body: React.ReactNode) => <section className={s.section} aria-labelledby={`extra-${id}`} data-extra={id}><div className={s.sectionHead}><h2 id={`extra-${id}`}>{title}</h2></div>{body}</section>;
  const pairs = (value: Fields[string]) => <ul role="list" className={s.contentsGrid}>{list(value).map((line, n) => { const [title, body] = pair(line); return <li key={n}><strong>{title}<span className={s.visuallyHidden}>: </span></strong><span>{text(body)}</span></li>; })}</ul>;
  const lines = (value: Fields[string]) => <ul className={s.usage}>{list(value).map((line, n) => <li key={n}>{text(line)}</li>)}</ul>;
  return <>
    <ProductVideo own={own} locale={locale} name={name} cover={cover} />
    {list(own.detail).length > 0 && section('detail', t.more, list(own.detail).map((line, n) => <p key={n} className={s.lede}>{text(line)}</p>))}
    {list(own.features).length > 0 && section('features', t.features, pairs(own.features))}
    {list(own.audience).length > 0 && section('audience', t.audience, lines(own.audience))}
    {list(own.contents).length > 0 && section('contents', t.contents, pairs(own.contents))}
    {files.size > 0 && section('preview', t.preview, <ul className={s.ownPreviews}>{list(own.preview_media).flatMap((id) => { const file = files.get(id); return file ? [<li key={id}><a href={mediaPath(id)}>
      <img src={mediaPath(id, file.sizes.at(-1) ?? 'original')} srcSet={srcSet(file) || undefined} sizes="(max-width: 700px) 44vw, 260px" width={file.width} height={file.height} alt={altOf(file, locale)} loading="lazy" decoding="async" /></a></li>] : []; })}</ul>)}
    {list(own.usage).length > 0 && !shown.includes('usage') && section('usage', t.usage, lines(own.usage))}
    {spec && section('spec', t.spec, <p>{text(spec)}</p>)}
  </>;
}
/** A line under the title, when one was written. */
export const Subtitle = ({ own }: { own: Fields }) => (str(own.subtitle) ? <span className={s.subtitle} data-subtitle>{str(own.subtitle)}</span> : null);
