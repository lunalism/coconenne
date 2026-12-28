import type { Locale } from '@/lib/i18n/config';
import { files } from '@/lib/portfolio/assets';
import { homeCopy } from '@/lib/content/server';
import s from '@/app/portfolio.module.css';

/** Apple's official badge, once per page (App Store marketing guidelines); other places use a text link. */
export async function StoreBadge({ locale }: { locale: Locale }) {
  const { store, badge } = (await homeCopy(locale)).t.hero;
  return <a className={s.badge} href={store} target="_blank" rel="noopener">
    <img src={files[`badge-${locale}`]} height={48} alt={badge} />
  </a>;
}
