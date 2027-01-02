import Link from 'next/link';
import type { SellerNotice } from '@/lib/admin/seller-notices';
import s from '@/app/site.module.css';

/** What does not fit together between the seller's details, the report, the telephone assistant and the published policies. Nothing when all fits. */
export function SellerNotices({ notices, base }: { notices: readonly SellerNotice[]; base: string }) {
  return notices.length === 0 ? null : <section className={s.note} style={{ marginBottom: 20 }} aria-labelledby="seller-notices" data-seller-notices={notices.length}>
    <h2 id="seller-notices" className={s.sectionTitle}>서로 맞지 않는 정보 {notices.length}건</h2>
    <p>자동으로 고치지 않습니다. 직접 확인한 뒤 해당 화면에서 바꿔 주세요.</p>
    <ul className={s.plainList}>{notices.map((notice) => <li key={notice.key + notice.text} data-seller-notice={notice.key}>{notice.text} <Link href={`${base}/settings/${notice.page}`}>{notice.link}</Link></li>)}</ul></section>;
}
