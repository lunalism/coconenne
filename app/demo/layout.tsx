import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { demoEnabled } from '@/lib/demo/mode';
import s from '@/app/site.module.css';

export const metadata = { robots: { index: false, follow: false } };

/**
 * The commerce demo is isolated under /demo. Every server action, page and the
 * /api/demo/receipt route repeats the flag + loopback check; this layout only
 * keeps the pages from rendering at all when the flag is off.
 */
export default async function DemoLayout({ children }: { children: React.ReactNode }) {
  await connection(); // evaluate the flag per request, not at build time
  if (!demoEnabled()) notFound();
  return <>
    <p className={s.note} role="note">로컬 데모 · 합성 계정과 SQLite 기록만 사용합니다. 실제 로그인·결제·고객 데이터와 연결되지 않습니다.</p>
    {children}
  </>;
}
