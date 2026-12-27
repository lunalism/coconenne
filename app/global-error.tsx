'use client';
import { useEffect } from 'react';

/**
 * A page could not be made at all. If this was the stored copy (lib/cache), the same address with `live` is answered by the
 * per-request tree, which shows the page without the part that failed. Once only: `live` is never answered from a stored page.
 */
export default function GlobalError() {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has('live')) return;
    url.searchParams.set('live', '1');
    window.location.replace(url);
  }, []);
  return <html lang="ko"><body style={{ fontFamily: 'sans-serif', padding: '3rem 1.5rem', lineHeight: 1.7 }}>
    <title>coconenne</title>
    <p>화면을 여는 중입니다. 잠시 뒤에도 그대로라면 새로 고침해 주세요.</p>
    <p lang="en">Opening the page. If nothing changes, please reload.</p>
  </body></html>;
}
