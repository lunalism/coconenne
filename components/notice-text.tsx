import { Fragment } from 'react';
import { noticeBlocks } from '@/lib/commerce/notices';
import s from '@/app/site.module.css';

export type NoticeText = { id: string; title: string; body: string };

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
 * what customers get, including the version shown under the text.
 */
export function PurchaseNotice({ notice }: { notice: NoticeText }) {
  return <section className={s.noticeDoc} aria-labelledby="purchase-consent" data-customer-notice="purchase">
    <h4 id="purchase-consent" className={s.noticeTitle}>{notice.title}</h4>
    <NoticeBody body={notice.body} />
    <p className={s.noticeVersion}>{`안내 버전 ${notice.id}`}</p>
  </section>;
}

export function DownloadNotice({ notice }: { notice: NoticeText }) {
  return <section className={s.noticeDoc} aria-labelledby="download-consent" data-customer-notice="download">
    <h4 id="download-consent" className={s.noticeTitle}>{notice.title}</h4>
    <NoticeBody body={notice.body} />
    <p className={s.noticeVersion}>{`안내 버전 ${notice.id}`}</p>
  </section>;
}
