import { Fragment } from 'react';
import { noticeBlocks, noticeEffectiveLabel } from '@/lib/commerce/notices';
import s from '@/app/site.module.css';

/** `id` is the stored version id: kept in the markup (`data-notice-version`) and in what is submitted, never in the visible text. */
export type NoticeText = { id: string; title: string; body: string; activatedAt?: string | null };

/** The line under a notice: when it took effect, in words (a Studio draft preview has no date yet). */
export function NoticeVersion({ notice }: { notice: NoticeText }) {
  return <p className={s.noticeVersion} data-notice-version={notice.id}>{noticeEffectiveLabel(notice.activatedAt) ?? '활성화한 날부터 적용'}</p>;
}

/**
 * The stored body laid out with headings, lists and paragraphs (lib/commerce/notices.ts noticeBlocks). Everything is
 * rendered as React text: no HTML from the notice is ever interpreted.
 */
export function NoticeBody({ body }: { body: string }) {
  const blocks = noticeBlocks(body);
  let section = 0;
  return <div className={s.noticeBody}>
    {blocks.map((block, index) => {
      if (block.type === 'heading') { section += 1; return <h5 key={index} className={s.noticeHeading} data-notice-section={section}>{block.text}</h5>; }
      if (block.type === 'list') return <ul key={index}>{block.items.map((item, i) => <li key={i}>{item}</li>)}</ul>;
      return <p key={index}>{block.text.split('\n').map((line, i) => <Fragment key={i}>{i > 0 && <br />}{line}</Fragment>)}</p>;
    })}
  </div>;
}

/**
 * The exact markup customers see for an active notice: the purchase notice inside the order form and the download
 * notice above the file button. Studio's preview renders these same components, so what the operator reviews is
 * what customers get, including the effective date shown under the text.
 */
export function PurchaseNotice({ notice }: { notice: NoticeText }) {
  return <section className={s.noticeDoc} aria-labelledby="purchase-consent" data-customer-notice="purchase">
    <h4 id="purchase-consent" className={s.noticeTitle}>{notice.title}</h4>
    <NoticeBody body={notice.body} />
    <NoticeVersion notice={notice} />
  </section>;
}

export function DownloadNotice({ notice }: { notice: NoticeText }) {
  return <section className={s.noticeDoc} aria-labelledby="download-consent" data-customer-notice="download">
    <h4 id="download-consent" className={s.noticeTitle}>{notice.title}</h4>
    <NoticeBody body={notice.body} />
    <NoticeVersion notice={notice} />
  </section>;
}
