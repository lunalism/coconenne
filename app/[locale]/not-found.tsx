import { ActionLink, Intro } from '@/components/storefront';
import { localePath } from '@/lib/i18n/config';
import { currentMessages } from '@/lib/i18n/server';

export default async function NotFound() {
  const { locale, t } = await currentMessages();
  return <><Intro label={t.notFound.eyebrow} title={t.notFound.title}>{t.notFound.text}</Intro>
    <ActionLink href={localePath(locale, '/')}>{t.notFound.home}</ActionLink></>;
}
