import { str, type Fields } from '@/lib/content/content';
import { altOf, mediaFiles } from '@/lib/content/media';
import { mediaPath, type Media } from '@/lib/content/media-path';
import type { Locale } from '@/lib/i18n/config';
import s from '@/app/site.module.css';

/** The one player for videos sent in Studio: the browser's own, never started by itself. With a picture to show, or `still`, nothing of the video is loaded before it is played. */
export function OwnVideo({ video, poster, still = false, name, locale, className }: { video: Media; /** An address. */ poster?: string; still?: boolean; name: string; locale: Locale; className: string }) {
  return <video className={className} style={still ? { aspectRatio: `${video.width} / ${video.height}`, width: `min(100%, calc(80vh * ${video.width / video.height}))` } : undefined} controls playsInline preload={still || poster ? 'none' : 'metadata'} poster={poster} width={video.width} height={video.height} src={mediaPath(video.id)} aria-label={altOf(video, locale) || name} />;
}
/** A picture as wide as a poster has to be. */
export const posterOf = (file: Media | undefined) => file && mediaPath(file.id, file.sizes.filter((size) => size <= 960).at(-1) ?? 'original');

const heads: Record<Locale, string> = { ko: '영상으로 보기', en: 'Watch the video', ja: '動画で見る' };
/** The video of a product, when one was chosen in Studio and visitors may see it; otherwise nothing. `cover` stands in where no picture was chosen. */
export async function ProductVideo({ own, locale, name, cover }: { own: Fields; locale: Locale; name?: string; cover?: string }) {
  const id = str(own.video_media), still = str(own.video_poster_media);
  if (!id) return null;
  const files = await mediaFiles([id, still].filter(Boolean).join(',')), video = files.get(id);
  if (video?.kind !== 'video') return null;
  return <section className={s.section} aria-labelledby="product-video" data-product-video><div className={s.sectionHead}><h2 id="product-video">{heads[locale]}</h2></div>
    <OwnVideo video={video} poster={posterOf(files.get(still)) ?? cover} still name={name || str(own.title) || heads[locale]} locale={locale} className={s.ownVideo} /></section>;
}
