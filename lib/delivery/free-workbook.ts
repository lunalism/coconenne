type Env = Record<string, string | undefined>;

/**
 * Direct download location of the free workbook (DEC-037). The browser fetches
 * the PDF straight from storage, so the file never passes through a Vercel
 * Function (4.5 MB response cap). Unset or invalid means "배포 준비 중": the
 * page shows no download link. Only https (or http on a loopback host, for
 * local tests) without embedded credentials is accepted.
 */
export function freeWorkbookUrlFrom(env: Env): string | null {
  const configured = env.COCONENNE_FREE_WORKBOOK_URL?.trim();
  if (!configured) return null;
  let url: URL;
  try {
    url = new URL(configured);
  } catch {
    return null;
  }
  const loopback = url.protocol === 'http:' && (url.hostname === '127.0.0.1' || url.hostname === 'localhost');
  if ((url.protocol !== 'https:' && !loopback) || url.username || url.password) return null;
  return url.href;
}
