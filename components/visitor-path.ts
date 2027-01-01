'use client';

import { usePathname } from 'next/navigation';
import { visitorPath } from '@/lib/i18n/config';

/** The visitor's address of this page without its language, the same on the server and in the browser (lib/i18n/config.ts). */
export const useVisitorPath = () => visitorPath(usePathname());
