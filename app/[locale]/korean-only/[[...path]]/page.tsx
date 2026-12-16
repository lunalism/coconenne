import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Group } from '@mantine/core';
import { ActionLink, Intro } from '@/components/storefront';
import { defaultLocale, localePath } from '@/lib/i18n/config';
import { currentMessages } from '@/lib/i18n/server';

export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Pages not yet translated (i18n Phase 1): catalog, product, free workbook, checkout, library and order pages in
 * English or Japanese. The proxy rewrites /en/books/… to /en/korean-only/books/… (the address bar keeps
 * /en/books/…), so none of those pages, their data, purchase notices or checkout run in another language. This
 * notice links to the same address in Korean, where everything works as before. Not served for Korean itself.
 */
export default async function KoreanOnly({ params, searchParams }: { params: Promise<{ path?: string[] }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { locale, t } = await currentMessages();
  if (locale === defaultLocale) notFound();
  const { path = [] } = await params;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value]) query.append(key, item);
  }
  // Segments arrive decoded; re-encode each so the Korean link is the same path (same product, same filters).
  const korean = `/${path.map(encodeURIComponent).join('/')}${query.size ? `?${query}` : ''}`;
  return <>
    <Intro label={t.koreanOnly.eyebrow} title={t.koreanOnly.title}>{t.koreanOnly.text}</Intro>
    <Group gap="sm" mb={56}>
      <ActionLink href={korean}>{t.koreanOnly.link}</ActionLink>
      <ActionLink href={localePath(locale, '/')} light>{t.koreanOnly.back}</ActionLink>
    </Group>
  </>;
}
