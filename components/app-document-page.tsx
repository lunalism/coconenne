import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AppDocument } from '@/components/app-document';
import { isAppKind } from '@/lib/apps';
import { plain, questions } from '@/lib/apps/content';
import { appDocuments, appState } from '@/lib/apps/server';
import { appUi } from '@/lib/apps/ui';
import { currentLocale } from '@/lib/i18n/server';
import { isPolicyLocale } from '@/lib/policies';
import { entityId, faqPage, mellowApp, webPage } from '@/lib/seo/jsonld';
import { pageMetadata } from '@/lib/seo/metadata';
import { StructuredData } from '@/lib/seo/structured-data';
import p from '@/app/policy.module.css';

export type AppDocumentProps = { params: Promise<{ app: string; document: string }>; searchParams: Promise<{ version?: string }> };

async function load({ params, searchParams }: AppDocumentProps) {
  const [locale, { app, document }, { version }] = await Promise.all([currentLocale(), params, searchParams]);
  if (!isAppKind(document)) return { locale, app, found: { state: 'none' } as const };
  return { locale, app, found: await appState(app, document, locale, typeof version === 'string' ? version : undefined) };
}
const heading = (name: string, title: string) => (title.includes(name) ? title : `${name} ${title}`);

export async function appDocumentMetadata(props: AppDocumentProps): Promise<Metadata> {
  const { locale, app, found } = await load(props);
  if (found.state !== 'shown') return {};
  const { view } = found, published = view.status === 'published' ? await appDocuments(app, locale) : null;
  const meta = await pageMetadata({ page: { kind: 'app-document', app, document: view.kind, locales: ['ko', 'en', 'ja'] }, title: heading(view.info.name, plain(view.content.title)), description: plain(view.content.description), card: app === 'mellow' ? `mellow-${locale}` : null });
  // An earlier, coming or unpublished version is for reading, not for searching.
  return published?.has(view.kind) ? meta : { ...meta, robots: { index: false, follow: false } };
}

/** /apps/<app>/support, /privacy and /terms, from Studio once they are published there. */
export async function AppDocumentPage(props: AppDocumentProps) {
  const { locale, app, found } = await load(props);
  if (found.state === 'none' || !isPolicyLocale(locale)) notFound();
  if (found.state === 'unavailable') { const ui = appUi[locale]; return <article className={p.page} data-policy-status="unavailable"><header className={p.head}><h1>{ui.unavailableTitle}</h1><p role="alert">{ui.unavailable}</p></header></article>; }
  const { view } = found, asked = view.kind === 'support' ? questions(view.content) : [];
  return <>
    {view.status === 'published' && <StructuredData page={{ kind: 'app-document', app, document: view.kind, locales: ['ko', 'en', 'ja'] }} nodes={({ canonical, language }) => [
      webPage({ canonical, name: heading(view.info.name, plain(view.content.title)), description: plain(view.content.description), language, ...(app === 'mellow' ? { about: entityId('/apps/mellow', 'app') } : {}) }),
      ...(app === 'mellow' ? [mellowApp()] : []), ...(asked.length ? [faqPage(canonical, language, asked)] : [])]} />}
    <AppDocument view={view} locale={locale} links={await appDocuments(app, locale)} />
  </>;
}
