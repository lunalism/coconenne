import Layout from '@/app/[locale]/layout';

export { generateMetadata, viewport } from '@/app/[locale]/layout';

/** Pages that are made once and kept (lib/cache/routes.ts). Same layout and same page components as app/[locale]; nothing is made while building. */
export const generateStaticParams = () => [];
export default Layout;
