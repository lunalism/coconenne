'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useSyncExternalStore } from 'react';

// Which main-menu section a page belongs to when its URL does not say so (/products/<slug> belongs to
// its category's catalog, and the category can change without the URL changing). The page renders
// <NavSection href="/diaries" />; SiteNav marks that link aria-current="true" for this path only.

type Section = { path: string; href: string } | null;
let section: Section = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

export function useNavSection(pathname: string) {
  const current = useSyncExternalStore(subscribe, () => section, () => null);
  return current?.path === pathname ? current.href : null;
}

export function NavSection({ href }: { href: string | null }) {
  const pathname = usePathname();
  useEffect(() => {
    section = href ? { path: pathname, href } : null;
    listeners.forEach((listener) => listener());
  }, [href, pathname]);
  return null;
}
