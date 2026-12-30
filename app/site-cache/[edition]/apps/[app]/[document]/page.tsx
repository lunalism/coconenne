import { AppDocumentPage, appDocumentMetadata } from '@/components/app-document-page';
import { openEdition } from '@/lib/i18n/server';

type Props = { params: Promise<{ app: string; document: string }> };
export const revalidate = 86400;
export const generateStaticParams = () => [];
export const generateMetadata = ({ params }: Props) => appDocumentMetadata({ params, searchParams: Promise.resolve({}) });
export default async function Stored({ params }: Props) { await openEdition(); return <AppDocumentPage params={params} searchParams={Promise.resolve({})} />; }
