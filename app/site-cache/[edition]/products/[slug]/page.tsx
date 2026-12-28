import { openEdition } from '@/lib/i18n/server';
import Page, { generateMetadata as metadata } from '@/app/[locale]/products/[slug]/page';

export const revalidate = 86400;
export const generateStaticParams = () => [];
type Params = { params: Promise<{ slug: string }> };
export const generateMetadata = ({ params }: Params) => metadata({ params });
export default async function Stored({ params }: Params) { await openEdition(); return <Page params={params} searchParams={Promise.resolve({})} />; }
