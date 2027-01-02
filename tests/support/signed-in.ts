/**
 * The address after Google: neither the sign-in page nor the way through it. `networkidle` alone is no proof, because the
 * sign-in page is idle already at the moment of the click; a test that then went on did so signed out.
 */
export const signedIn = (url: URL) => url.hostname === '127.0.0.1' && !/^(\/(en|ja))?\/(login|auth)(\/|$)/.test(url.pathname);
