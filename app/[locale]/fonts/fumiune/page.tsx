import { Intro } from '@/components/storefront';
import { currentMessages } from '@/lib/i18n/server';
import { pageMetadata } from '@/lib/seo/metadata';
import s from '@/app/site.module.css';

export async function generateMetadata() {
  const { locale, t } = await currentMessages();
  return pageMetadata({ page: { kind: 'fumiune' }, title: `FUMIUNE · ${t.fumiune.eyebrow}`, description: `${t.fumiune.lead} ${t.fumiune.status}`, card: `fumiune-${locale}` });
}

export default async function Fumiune() {
  const { locale, t } = await currentMessages();
  const body = <><Intro label={t.fumiune.eyebrow} title="FUMIUNE">{t.fumiune.lead}</Intro>
    <section className={s.card}><h2>{t.fumiune.statusTitle}</h2><p>{t.fumiune.status}</p></section></>;
  // Korean keeps its word-boundary wrapping wrapper (.koProse, DEC-081).
  return locale === 'ko' ? <div className={s.koProse}>{body}</div> : body;
}
