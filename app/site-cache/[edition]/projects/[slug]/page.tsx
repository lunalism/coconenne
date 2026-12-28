import { openEdition } from '@/lib/i18n/server';
import Page from '@/app/[locale]/projects/[slug]/page';

export { generateMetadata } from '@/app/[locale]/projects/[slug]/page';
export const revalidate = 86400;
export const generateStaticParams = () => [];
export default async function Stored({ params }: { params: Promise<{ slug: string }> }) { await openEdition(); return <Page params={params} />; }
