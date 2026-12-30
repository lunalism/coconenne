import { AppDocumentPage, appDocumentMetadata, type AppDocumentProps } from '@/components/app-document-page';

export const generateMetadata = (props: AppDocumentProps) => appDocumentMetadata(props);
export default function Document(props: AppDocumentProps) { return <AppDocumentPage {...props} />; }
