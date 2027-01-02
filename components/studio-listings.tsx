import Link from 'next/link';
import { ListingForm } from '@/components/studio-listing-form';
import { CatalogReturn } from '@/components/studio-return';
import { PendingButton } from '@/components/pending-button';
import { exactKst, shortKst } from '@/lib/admin/list';
import { listingStatus, listingTone, listingUse, listingViews, optionStatus, type ListingRow } from '@/lib/admin/listings';
import type { OffersData } from '@/lib/admin/offers';
import { builtInCheckedOn, listingNames, storeTally, type ListingId } from '@/lib/commerce/listings';
import type { OfferSaveState } from '@/app/[locale]/studio/offer-actions';
import s from '@/app/site.module.css';

export type ListingActions = { save: (id: string, revision: number, previous: OfferSaveState, form: FormData) => Promise<OfferSaveState>; check: (id: string, form: FormData) => Promise<void>;
  confirm: (id: string, revision: number, form: FormData) => Promise<void>; reset: (id: string, revision: number, form: FormData) => Promise<void> };
const languages = { ko: '한국어', en: '영어', ja: '일본어' };
const savedText: Record<string, string> = { listing_ok: '상품 페이지가 열리고, 모든 옵션 이름과 가격이 판매처와 같습니다.', listing_differs: '상품 페이지는 열리지만 이름이나 가격이 다른 옵션이 있습니다. 이름이 다른 옵션은 상품 주소로만 연결됩니다. 판매처 화면과 비교해 주세요.',
  listing_problem: '상품 페이지가 열리지 않습니다. 방문자에게는 구매 버튼을 숨겼습니다.', listing_unknown: '저장된 내용은 그대로 있지만 판매처가 자동 확인에 답하지 않았습니다. 주소를 직접 열어 옵션까지 본 뒤 “직접 확인했습니다”를 눌러 주세요.', listing_reset: '처음 값으로 되돌렸습니다.' };

/** Studio → 판매 링크: the product pages on the store. One change here moves every month, length or colour that uses the page. */
export function ListingsView({ rows, offers, base, open = '', saved, actions }: { rows: readonly ListingRow[] | null; offers: OffersData | null; base: string; open?: string; saved?: string; actions?: ListingActions }) {
  const path = `${base}/links`, views = listingViews(rows ?? []), one = views.find((view) => view.listing.id === open), can = rows === null ? undefined : actions, tally = storeTally(views.map((view) => view.listing));
  return <section className={s.studioSection} aria-labelledby="listings" data-listings>
    <div className={s.noticeHead}><h2 id="listings" className={s.sectionTitle}>판매처 상품 페이지</h2>{one && <CatalogReturn list="links">목록으로</CatalogReturn>}</div>
    {saved && savedText[saved] && <p className={s.note} role="status" data-listing-saved={saved}>{savedText[saved]}</p>}
    <p className={s.meta}>교재 열두 달이나 다이어리 옵션처럼 한 상품 페이지를 함께 쓰는 것들의 주소, 옵션 이름과 가격입니다. 여기서 한 번 바꾸면 연결된 화면이 모두 바뀝니다. 아래 상품별 판매 링크를 따로 저장했다면 그 링크가 먼저입니다.</p>
    {rows === null && <p className={s.note} role="status">아직 데이터베이스에 저장할 자리가 없어 보기만 할 수 있습니다 (마이그레이션 26 적용 전).</p>}
    {one ? <article className={s.card} data-listing-edit={one.listing.id}>
      <p><strong>{listingNames[one.listing.id]}</strong> <Status view={one} /></p>
      <p className={s.meta}>파일 언어: {languages[one.listing.language]} · {one.stored ? (one.checkedAt ? <time dateTime={one.checkedAt} title={exactKst(one.checkedAt)}>{shortKst(one.checkedAt)} 확인{one.note ? `: ${one.note}` : ''}</time> : '저장한 뒤 아직 확인하지 않았습니다') : `처음 값 (${builtInCheckedOn}에 판매처에서 확인)`}</p>
      <Own id={one.listing.id} offers={offers} path={path} />
      <ListingForm key={one.revision} listing={one.listing} action={can?.save.bind(null, one.listing.id, one.revision)} />
      <div className={s.inline}><a href={one.listing.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">상품 페이지 열어 보기 ↗</a>
        {one.stored && <><form action={can?.check.bind(null, one.listing.id)}><PendingButton size="xs" variant="default" disabled={!can}>다시 확인</PendingButton></form>
          <form action={can?.confirm.bind(null, one.listing.id, one.revision)}><label><input type="checkbox" required disabled={!can} /> 모든 옵션 이름까지 봤습니다</label> <PendingButton size="xs" variant="default" disabled={!can}>직접 확인했습니다</PendingButton></form>
          <form action={can?.reset.bind(null, one.listing.id, one.revision)}><label><input type="checkbox" required disabled={!can} /> 저장한 내용을 버립니다</label> <PendingButton size="xs" variant="default" disabled={!can}>처음 값으로 되돌리기</PendingButton></form></>}</div>
    </article>
    : <><p className={s.meta} data-listing-tally>유료 상품 페이지 <strong>{tally.pages}개</strong>에 판매처 옵션 <strong>{tally.options}개</strong> (묶음 {tally.bundles}개 포함), 옵션이 없는 무료·샘플 페이지 {tally.freePages}개</p><div className={s.scroll}><table className={`${s.table} ${s.stackTable}`}><thead><tr><th scope="col">상품 페이지</th><th scope="col">상태</th><th scope="col">옵션</th><th scope="col">쓰이는 곳</th><th scope="col">관리</th></tr></thead>
      <tbody>{views.map((view) => { const { listing } = view, checked = listing.options.filter((option) => optionStatus(listing, option) === '옵션 검증 완료').length; return <tr key={listing.id} data-listing={listing.id}>
        <th scope="row">{listingNames[listing.id]}{view.stored && <span className={s.meta}> · 직접 저장함</span>}</th><td data-label="상태"><Status view={view} /></td>
        <td data-label="옵션">{listing.options.length ? `${checked} / ${listing.options.length} 검증` : '옵션 없음'}</td><td data-label="쓰이는 곳">{listingUse(listing.id, offers).pages}</td>
        <td data-label="관리"><Link href={`${path}?listing=${listing.id}`}>열기</Link></td></tr>; })}</tbody></table></div></>}
  </section>;
}

function Status({ view }: { view: ReturnType<typeof listingViews>[number] }) {
  const status = listingStatus(view.listing);
  return <span className={s.pill} data-tone={listingTone(status)} data-listing-status={status}>{status}</span>;
}
/** Products whose own link comes before this page: nothing here changes them. */
function Own({ id, offers, path }: { id: ListingId; offers: OffersData | null; path: string }) {
  const { own } = listingUse(id, offers);
  return own.length ? <details className={s.notice} data-listing-own={own.length}><summary>따로 저장한 판매 링크가 먼저 쓰이는 상품 {own.length}개</summary><p>아래 상품은 상품별 판매 링크가 저장되어 있어 이 화면의 주소와 가격을 쓰지 않습니다. 이 화면을 쓰게 하려면 그 링크를 지워 주세요.</p>
    <ul className={s.plainList}>{own.map((slug) => <li key={slug}><Link href={`${path}?edit=${slug}`}>{offers?.products.find((product) => product.slug === slug)?.title ?? slug}</Link></li>)}</ul></details> : null;
}
