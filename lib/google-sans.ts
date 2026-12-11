import { Google_Sans } from 'next/font/google';

/**
 * Google Sans Medium for the Sign in with Google button only (Google's branding
 * guidelines specify Google Sans Medium 14/20). next/font downloads it at build
 * time and serves it from this site: no request to Google at runtime. It has no
 * Hangul, so the Korean part of the label falls back to the site font.
 */
export const googleSans = Google_Sans({ weight: '500', subsets: ['latin'], display: 'swap', variable: '--font-google-sans' });
