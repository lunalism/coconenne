import { openEdition } from '@/lib/i18n/server';
import Page, { generateMetadata as metadata } from '@/app/[locale]/apps/mellow/page';

export const revalidate = 86400;
export const generateMetadata = () => metadata();
export default async function Stored() { await openEdition(); return <Page />; }
