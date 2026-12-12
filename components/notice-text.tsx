import s from '@/app/site.module.css';

export type NoticeText = { id: string; title: string; body: string };

/**
 * The exact markup customers see for an active notice: the purchase notice inside the order form and the download
 * notice above the file button. Studio's preview renders these same components, so what the operator reviews is
 * what customers get. Text is rendered as text (no HTML), line breaks kept.
 */
export function PurchaseNotice({ notice }: { notice: NoticeText }) {
  return <section className={s.note} aria-labelledby="purchase-consent"><h4 id="purchase-consent">{notice.title}</h4>
    <p style={{ whiteSpace: 'pre-wrap' }}>{notice.body}</p><p className={s.meta}>안내 버전 {notice.id}</p></section>;
}

export function DownloadNotice({ notice }: { notice: NoticeText }) {
  return <details open style={{ marginBottom: 12 }}>
    <summary>{notice.title} <small>(버전 {notice.id})</small></summary>
    <p style={{ whiteSpace: 'pre-wrap' }}>{notice.body}</p>
  </details>;
}
