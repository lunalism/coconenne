import type { Metadata } from 'next';

/**
 * <link> declarations of the official “c.” icon (DEC-087). One of each kind, no duplicates:
 *   favicon.ico   16/32/48, for browsers and tools that only look at /favicon.ico (also requested without any link)
 *   icon.svg      scalable, transparent; modern browsers' tab icon
 *   icon-96.png   Google Search result favicon (a multiple of 48 px, Google Search Central “Define a favicon”)
 *   icon-192.png  Android home screen and Chrome (opaque ivory)
 *   apple-touch-icon.png  180 px, opaque ivory, square corners (iOS and iPadOS round them)
 * favicon-16/32/48.png and icon-512.png exist as files (the ICO's sources; a future Organization logo) but are not
 * linked. No web manifest: no PWA, no service worker, no install prompt.
 */
export const iconLinks: NonNullable<Metadata['icons']> = {
  icon: [
    { url: '/favicon.ico', sizes: '16x16 32x32 48x48' },
    { url: '/icon.svg', type: 'image/svg+xml' },
    { url: '/icon-96.png', type: 'image/png', sizes: '96x96' },
    { url: '/icon-192.png', type: 'image/png', sizes: '192x192' },
  ],
  apple: [{ url: '/apple-touch-icon.png', sizes: '180x180' }],
};
