import { koreanFreeAccess } from '@/lib/delivery/korean-free-workbook';
import { previewGaps } from '@/lib/preview-settings';
import s from '@/app/site.module.css';

/** For the owner, on Vercel Preview deployments only: settings that are not connected there. Never in production. */
export function PreviewNotice() {
  const gaps = previewGaps(process.env, koreanFreeAccess().state === 'public');
  if (!gaps.length) return null;
  return <details className={s.previewNotice} lang="ko" data-preview-notice>
    <summary>미리보기 배포입니다. 설정 {gaps.length}가지가 연결되지 않아 일부 상품이 실제 사이트와 다르게 보입니다.</summary>
    <ul>{gaps.map((gap) => <li key={gap.names[0]}>{gap.affects}: <code>{gap.names.join(', ')}</code></li>)}</ul>
  </details>;
}
