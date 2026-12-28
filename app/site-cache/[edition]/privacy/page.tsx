import { openEdition } from '@/lib/i18n/server';
import Page, { generateMetadata as metadata } from '@/app/[locale]/privacy/page';

export const revalidate = 86400;
export const generateMetadata = () => metadata({ searchParams: Promise.resolve({}) });
export default async function Stored() { await openEdition(); return <Page searchParams={Promise.resolve({})} />; }
