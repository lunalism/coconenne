import { connection } from 'next/server';
import { DueCheck } from '@/components/due-check';
import { endPreview } from '@/app/[locale]/studio/content-actions';
import { isStoredRender } from '@/lib/cache/render';
import { nextDue, showingDrafts, siteCopy } from '@/lib/content/server';
import { localePath, type Locale } from '@/lib/i18n/config';
import s from '@/app/site.module.css';

/** The one-line notice from Studio, on every page while it is on; and the clock for what is planned (components/due-check.tsx). */
export async function SiteNotice({ locale }: { locale: Locale }) {
  const [{ notice }, due] = await Promise.all([siteCopy(locale), nextDue()]);
  return <>
    {due && <DueCheck at={due} />}
    {notice && <p className={s.siteNotice} role="note" data-site-notice>{notice.url ? <a href={notice.url.startsWith('/') ? localePath(locale, notice.url) : notice.url}>{notice.text}</a> : notice.text}</p>}
  </>;
}

/** Only for the operator who opened a preview: the page shows drafts, and how to leave. */
export async function DraftBar() {
  if (await isStoredRender()) return null;
  await connection();
  if (!(await showingDrafts())) return null;
  return <form action={endPreview} className={s.draftBar} lang="ko" data-draft-bar>
    <p><strong>초안 미리보기</strong> 운영자에게만 보입니다. 방문자는 아직 공개된 내용을 봅니다.</p><button type="submit">미리보기 끝내기</button>
  </form>;
}
