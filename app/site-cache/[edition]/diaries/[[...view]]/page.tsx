import { diaryFilterQuery } from '@/lib/cache/routes';
import { openEdition } from '@/lib/i18n/server';
import Page, { generateMetadata as metadata } from '@/app/[locale]/diaries/page';

export const revalidate = 86400;
export const generateStaticParams = () => [];
export const generateMetadata = () => metadata();
/** One stored page per filter; the address in the browser keeps its query (lib/cache/routes.ts). */
export default async function Stored({ params }: { params: Promise<{ view?: string[] }> }) {
  await openEdition();
  return <Page searchParams={Promise.resolve(diaryFilterQuery((await params).view))} />;
}
