import type { Metadata } from 'next';
import { ActionLink, Intro } from '@/components/storefront';
import { localePath } from '@/lib/i18n/config';
import { currentMessages } from '@/lib/i18n/server';

/** Its own title (it showed the home page's before) and never indexed; Next.js also sends noindex with every 404. */
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await currentMessages();
  return { title: t.notFound.eyebrow, description: t.notFound.text, robots: { index: false, follow: false } };
}

export default async function NotFound() {
  const { locale, t } = await currentMessages();
  return <><Intro label={t.notFound.eyebrow} title={t.notFound.title}>{t.notFound.text}</Intro>
    <ActionLink href={localePath(locale, '/')}>{t.notFound.home}</ActionLink></>;
}
