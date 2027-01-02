import Link from 'next/link';
import type { ReactNode } from 'react';
import { OfferForm } from '@/components/studio-offer-form';
import { CatalogReturn } from '@/components/studio-return';
import { PendingButton } from '@/components/pending-button';
import { exactKst, shortKst } from '@/lib/admin/list';
import { linkNotes, offerGroups, offerStatus, offerSummary, type OffersData, type OfferRow, type SiteFacts } from '@/lib/admin/offers';
import { auditLabel } from '@/lib/admin/audit';
import { offerLocales, offerPrice, platforms, priceModes } from '@/lib/commerce/offers';
import { switchLabels, switchNames, type Switches } from '@/lib/site/switches';
import type { OfferSaveState } from '@/app/[locale]/studio/offer-actions';
import s from '@/app/site.module.css';

export type OffersResult = { ok: true; data: OffersData } | { ok: false; code: string };
type Act = (form: FormData) => Promise<void>;
export type OfferActions = { save: (slug: string, revision: number, previous: OfferSaveState, form: FormData) => Promise<OfferSaveState>; edition: (key: string, previous: OfferSaveState, form: FormData) => Promise<OfferSaveState>;
  check: (id: string, slug: string, form: FormData) => Promise<void>; confirm: (id: string, url: string, slug: string, form: FormData) => Promise<void>; remove: (id: string, revision: number, slug: string, form: FormData) => Promise<void> };
const Pill = ({ tone, children }: { tone: string; children: ReactNode }) => <span className={s.pill} data-tone={tone}>{children}</span>;
const missing = (code: string) => (['PGRST202', '42883'].includes(code) ? '판매 링크를 저장할 자리가 아직 데이터베이스에 없습니다 (마이그레이션 24 적용 전). 그때까지 유료 상품은 “판매 준비 중”으로 보입니다.' : `읽지 못했습니다. 잠시 뒤 새로 고쳐 주세요. (${code})`);
const savedText: Record<string, string> = { offer: '저장했습니다. 방문자 화면에 바로 반영됩니다.', offer_problem: '저장했지만 상품 페이지가 열리지 않습니다. 방문자에게는 구매 버튼을 숨겼습니다. 주소를 확인해 주세요.',
  offer_unknown: '저장했지만 판매처가 자동 확인에 답하지 않았습니다. 주소를 직접 열어 보고 “직접 열어 확인했습니다”를 눌러 주세요.', link_ok: '주소가 열리는 것을 확인했습니다. 판매 중인 상품에는 이제 구매 버튼이 보입니다.', link_problem: '상품 페이지가 열리지 않습니다. 방문자에게는 구매 버튼을 숨겼습니다.',
  link_unknown: '판매처가 자동 확인에 답하지 않았습니다. 주소를 직접 열어 보고 “직접 열어 확인했습니다”를 눌러 주세요.', removed: '판매 링크를 지웠습니다.',
  compared: '판매처의 공개 페이지를 한 번씩 읽어 옵션 이름과 가격을 비교했습니다. 결과는 아래 검증 상태에 있습니다.', compared_unknown: '판매처가 답하지 않아 비교하지 못했습니다. 지난 기록은 바뀌지 않았습니다. 잠시 뒤 다시 눌러 주세요.' };

/** Studio → 판매 링크: where each paid product is sold, in which language, and what visitors see because of it. */
export function OffersView({ result, base, edit = '', edition = '', saved, actions, overview }: { /** The list of every product as it is really sold (components/studio-links.tsx). Without it: the links saved for single products, for the review copy. */ overview?: ReactNode; result: OffersResult; base: string; edit?: string; edition?: string; saved?: string; actions?: OfferActions }) {
  if (!result.ok) return <div className={s.studioBody} data-offers><div className={s.loadError} role="alert"><p>{missing(result.code)}</p></div>{overview}</div>;
  const { data } = result, path = `${base}/links`, groups = offerGroups(data.products), sum = offerSummary(data);
  const product = data.products.find((item) => item.slug === edit), group = groups.find((item) => item.edition && item.key === edition);
  const rows = data.offers.filter((row) => row.slug === edit);
  return <div className={s.studioBody} data-offers>
    {saved && savedText[saved] && <p className={s.note} role="status">{savedText[saved]}</p>}
    {!overview && <p className={s.meta}>공개 상품 {sum.published}개 · 상품별 링크로 파는 상품 <strong data-selling>{sum.selling}</strong>개 · 상품 페이지 연결을 쓰는 상품 {sum.without}개 · 확인 전 {sum.unchecked}개 · 확인 필요 {sum.problem}개</p>}
    {product && <section className={s.studioSection} aria-labelledby="offer-edit" data-offer-edit={product.slug}>
      <div className={s.noticeHead}><h2 id="offer-edit" className={s.sectionTitle}>{product.title}</h2>{overview ? <CatalogReturn list="links">목록으로</CatalogReturn> : <Link href={path}>목록으로</Link>}</div>
      {rows.map((row) => <article key={row.id} className={s.card}><OfferHead row={row} published={product.status === 'published'} />
        <OfferForm row={row} locale={row.locale} action={actions?.save.bind(null, product.slug, row.revision)} key={row.revision} /><RowActions row={row} actions={actions} /></article>)}
      <details className={s.card} open={rows.length === 0}><summary>{rows.length ? '다른 언어의 판매 링크 추가' : '판매 링크 추가'}</summary>
        <OfferForm row={null} locale={rows.length ? 'en' : 'all'} action={actions?.save.bind(null, product.slug, 0)} /></details>
    </section>}
    {group && <section className={s.studioSection} aria-labelledby="edition-edit" data-edition-edit>
      <div className={s.noticeHead}><h2 id="edition-edit" className={s.sectionTitle}>{group.name} · 색상 {group.products.length}개 한 번에</h2>{overview ? <CatalogReturn list="links">목록으로</CatalogReturn> : <Link href={path}>목록으로</Link>}</div>
      <article className={s.card}><OfferForm row={null} locale="all" edition={group.products} action={actions?.edition.bind(null, group.key)} /></article>
    </section>}
    {!product && !group && overview}
    {!product && !group && !!overview && <details open className={s.card} data-edition-links><summary>다이어리 색상 한 번에 연결</summary><p className={s.meta}>같은 기간의 다섯 색상에 개별 링크를 한꺼번에 저장합니다. 공통 판매 페이지를 쓰는 동안에는 필요하지 않습니다.</p><ul className={s.plainList}>{groups.filter((item) => item.edition).map((item) => <li key={item.key}>{item.name} · <Link href={`${path}?edition=${encodeURIComponent(item.key)}`} aria-label={`${item.name}: 색상 한 번에 연결`}>색상 한 번에 연결</Link></li>)}</ul></details>}
    {!product && !group && !overview && groups.map((item) => <section key={item.key} className={s.studioSection} aria-label={item.name}>
      <div className={s.noticeHead}><h2 className={s.sectionTitle}>{item.name}</h2>{item.edition && <Link href={`${path}?edition=${encodeURIComponent(item.key)}`}>색상 한 번에 연결</Link>}</div>
      <div className={s.scroll}><table className={`${s.table} ${s.stackTable}`}><thead><tr><th scope="col">상품</th><th scope="col">판매 링크</th><th scope="col">가격 표시</th><th scope="col">관리</th></tr></thead>
        <tbody>{item.products.map((entry) => { const own = data.offers.filter((row) => row.slug === entry.slug); return <tr key={entry.slug} data-offer-row={entry.slug}>
          <th scope="row">{entry.title}{entry.status !== 'published' && <> <Pill tone="muted">비공개</Pill></>}</th>
          <td data-label="판매 링크">{own.length ? <span className={s.offerPills}>{own.map((row) => { const status = offerStatus(row, entry.status === 'published'); return <Pill key={row.id} tone={status.tone}>{`${offerLocales[row.locale]} · ${status.label}`}</Pill>; })}</span> : <Pill tone="muted">따로 저장한 링크 없음</Pill>}</td>
          <td data-label="가격 표시">{own[0] ? priceModes[own[0].price_mode] : '–'}</td><td data-label="관리"><Link href={`${path}?edit=${entry.slug}`}>링크 편집</Link></td></tr>; })}</tbody></table></div>
    </section>)}
  </div>;
}

function OfferHead({ row, published }: { row: OfferRow; published: boolean }) {
  const status = offerStatus(row, published);
  const price = offerPrice({ platform: row.platform, locale: row.locale, state: 'on_sale', url: row.url, priceMode: row.price_mode, priceMinor: row.price_minor, currency: row.currency, buttonLabel: null }, 'ko');
  return <><p><strong>{platforms[row.platform].name} · {offerLocales[row.locale]}</strong> <Pill tone={status.tone}>{status.label}</Pill>{price && ` ${price}`}</p>
    <p className={s.offerUrl}>{row.url}</p>
    <p className={s.meta}>{row.checked_at ? <time dateTime={row.checked_at} title={exactKst(row.checked_at)}>{shortKst(row.checked_at)} 확인: {linkNotes[row.link_note ?? ''] ?? '결과 기록 없음'}</time> : '아직 주소를 확인하지 않았습니다. 확인되기 전에는 방문자에게 구매 버튼이 보이지 않습니다.'}</p></>;
}
function RowActions({ row, actions }: { row: OfferRow; actions?: OfferActions }) {
  return <div className={s.inline}>
    <a href={row.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">주소 열어 보기 ↗</a>
    <form action={actions?.check.bind(null, row.id, row.slug)}><PendingButton size="xs" variant="default" disabled={!actions}>다시 확인</PendingButton></form>
    {row.link_state !== 'ok' && <form action={actions?.confirm.bind(null, row.id, row.url, row.slug)}><PendingButton size="xs" variant="default" disabled={!actions}>직접 열어 확인했습니다</PendingButton></form>}
    <form action={actions?.remove.bind(null, row.id, row.revision, row.slug)}><label><input type="checkbox" required disabled={!actions} /> 이 링크를 지웁니다 (상품은 그대로)</label> <PendingButton size="xs" variant="default" disabled={!actions}>지우기</PendingButton></form>
  </div>;
}

export type Selling = { now: number; all: number; diaries: number; workbooks: number };
export type SiteResult = { ok: true; data: SiteFacts } | { ok: false; code: string };

/** What is known of earlier purchases and the last changes. The dashboard shows it alone; the demo under its cards. */
export function StudioRecord({ base, site, shop = true }: { base: string; site: SiteResult; shop?: boolean }) {
  return <div className={s.studioBody} data-studio-record>
    {shop && site.ok && site.data.earlier.orders > 0 && <section className={s.studioSection} aria-labelledby="home-earlier"><h2 id="home-earlier" className={s.sectionTitle}>기존 구매</h2>
      <p>구매자 {site.data.earlier.buyers}명 · 결제 완료 {site.data.earlier.paid}건 · 입금 대기 {site.data.earlier.unpaid}건 · 환불 처리 중 {site.data.earlier.refunding}건 <Link href={`${base}/orders`}>주문 보기</Link></p></section>}
    <section className={s.studioSection} aria-labelledby="home-recent"><h2 id="home-recent" className={s.sectionTitle}>최근 변경 기록</h2>
      {site.ok ? site.data.recent.length ? <ul className={s.plainList}>{site.data.recent.map((item, index) => <li key={index}><time dateTime={item.at} title={exactKst(item.at)}>{shortKst(item.at)}</time> · {auditLabel(item.kind)}</li>)}</ul> : <p className={s.meta}>아직 기록이 없습니다.</p> : <p className={s.meta}>{missing(site.code)}</p>}
      <p><Link href={`${base}/audit`}>전체 기록</Link></p></section>
  </div>;
}

/** The front page of /demo/studio while products are sold elsewhere. The Studio itself shows components/studio-dashboard.tsx. */
export function StudioHome({ base, offers, site, seller, policies, selling = null, shop = true }: { /** What the Korean pages offer right now, by the same rule as their buttons; null when it could not be read. */ selling?: Selling | null; shop?: boolean; base: string; offers: OffersResult; site: SiteResult; seller: readonly string[] | null; policies: { title: string; published: boolean }[] | null }) {
  const sum = offers.ok ? offerSummary(offers.data) : null, open = policies?.filter((policy) => !policy.published) ?? [];
  const cards: { title: string; value: ReactNode; detail: ReactNode; href: string; tone: string }[] = [
    { title: '공개 상품', value: site.ok ? `${site.data.products.published}개` : '확인 안 됨', detail: site.ok ? site.data.products.draft ? `작성 중 ${site.data.products.draft}개는 예전 자체 판매용 상품 등록이며 Gumroad 판매와 관계없습니다` : '작성 중인 상품 없음' : missing(site.code), href: `${base}/products`, tone: 'muted' },
    { title: '판매 중인 상품', value: selling ? `${selling.now} / ${selling.all}` : '확인 안 됨', detail: selling ? `이전 상품과 기본 교재 가운데 한국어 화면에서 구매 버튼이 열린 상품입니다. 다이어리 ${selling.diaries}개, 월간 교재 ${selling.workbooks}개${sum && sum.unchecked + sum.problem ? ` · 따로 저장한 링크 중 확인 전 ${sum.unchecked}개, 확인 필요 ${sum.problem}개` : ''}` : missing(offers.ok ? '' : offers.code), href: `${base}/links`, tone: sum?.problem ? 'danger' : selling && selling.now === selling.all ? 'ok' : 'warn' },
    { title: '사업자 정보', value: seller === null ? '확인 안 됨' : seller.length ? `${seller.length}개 비어 있음` : '모두 입력함', detail: seller?.join(', ') || '필수 공개 항목', href: `${base}/settings/seller`, tone: seller?.length ? 'warn' : 'ok' },
    { title: '정책', value: policies === null ? '확인 안 됨' : `${policies.length - open.length} / ${policies.length} 공개`, detail: open.length ? `공개 전: ${open.map((policy) => policy.title).join(', ')}` : '모든 정책이 공개되어 있습니다', href: `${base}/settings/policies`, tone: open.length ? 'warn' : 'ok' },
  ];
  return <div className={s.studioBody} data-studio-home>
    <section className={s.studioSection} aria-labelledby="home-now"><h2 id="home-now" className={s.sectionTitle}>운영 현황</h2>
      <div className={s.homeCards}>{cards.map((card) => <article key={card.title} className={s.card} data-home-card={card.title}><h3 className={s.sectionTitle}><Link href={card.href}>{card.title}</Link></h3><p><Pill tone={card.tone}>{card.value}</Pill></p><p className={s.cellNote}>{card.detail}</p></article>)}</div></section>
    <StudioRecord base={base} site={site} shop={shop} />
  </div>;
}

/** Studio → 설정 → 사이트 운영. */
export function SiteView({ result, switches, hosting, saved, setSwitch, save }: { result: SiteResult; switches: Switches; hosting: string | null; saved?: string; setSwitch?: (name: string, on: boolean, form: FormData) => Promise<void>; save?: Act }) {
  const facts = result.ok ? result.data : null;
  return <div className={s.studioBody} data-site-settings>
    {saved && <p className={s.note} role="status">{saved === 'switch' ? '바꿨습니다. 바로 적용됩니다.' : '저장했습니다. 사이트 아래쪽에 바로 표시됩니다.'}</p>}
    {!result.ok && <div className={s.loadError} role="alert"><p>{missing(result.code)}</p></div>}
    <section className={s.studioSection} aria-labelledby="site-host"><h2 id="site-host" className={s.sectionTitle}>호스팅 서비스 제공자</h2>
      <p className={s.meta}>사이트 아래쪽 사업자 정보에 표시됩니다. 비워 두면 지금 서버를 운영하는 회사를 자동으로 표시합니다. 지금 표시: <strong>{hosting ?? '표시 안 함'}</strong></p>
      <form action={save} className={s.inline}><input className={s.input} name="hosting" aria-label="호스팅 회사 이름" defaultValue={facts?.hosting_provider ?? ''} maxLength={80} autoComplete="off" /><PendingButton size="xs" disabled={!save || !facts}>저장</PendingButton></form></section>
    <section className={s.studioSection} aria-labelledby="site-locks"><h2 id="site-locks" className={s.sectionTitle}>데이터베이스 잠금</h2>
      <p className={s.meta}>화면이나 서버 설정이 잘못되어도 데이터베이스가 한 번 더 막습니다. 이미 있는 회원과 주문은 바뀌지 않습니다.</p>
      <ul className={s.plainList}>{(['own_orders', 'new_members'] as const).map((name) => { const item = facts?.switches[name]; return <li key={name} data-site-switch={name} data-on={item?.enabled}>
        <strong>{switchLabels[name]}</strong> {item ? <Pill tone={item.enabled ? 'warn' : 'ok'}>{item.enabled ? '열려 있음' : '막혀 있음'}</Pill> : <Pill tone="muted">확인 안 됨</Pill>}
        {item && !item.enabled && !switches[name] ? <span className={s.meta}>외부 판매로 운영하는 동안에는 여기서 열 수 없습니다.</span> : item && <form action={setSwitch?.bind(null, name, !item.enabled)} className={s.inline}><label><input type="checkbox" name="confirmed" required /> {item.enabled ? '새로 받지 않도록 막습니다' : '다시 받도록 엽니다'}</label><PendingButton size="xs" variant="default" disabled={!setSwitch}>{item.enabled ? '막기' : '열기'}</PendingButton></form>}</li>; })}</ul></section>
    <section className={s.studioSection} aria-labelledby="site-switches"><h2 id="site-switches" className={s.sectionTitle}>기능별 상태</h2>
      <p className={s.meta}>서버 설정으로 정해지며 여기서는 확인만 합니다. 바꾸려면 호스팅의 환경변수 COCONENNE_SWITCHES를 고친 뒤 다시 배포합니다.</p>
      <div className={s.scroll}><table className={s.table}><thead><tr><th scope="col">기능</th><th scope="col">상태</th><th scope="col">설정 이름</th></tr></thead><tbody>{switchNames.map((name) => <tr key={name} data-switch={name}><th scope="row">{switchLabels[name]}</th><td><Pill tone={switches[name] ? 'ok' : 'muted'}>{switches[name] ? '켜짐' : '꺼짐'}</Pill></td><td><code>{name}</code></td></tr>)}</tbody></table></div></section>
    {facts && <section className={s.studioSection} aria-labelledby="site-earlier"><h2 id="site-earlier" className={s.sectionTitle}>기존 회원과 구매 (개수만)</h2>
      <ul className={s.plainList} data-earlier><li>가입 계정 {facts.earlier.members}개 (운영자 {facts.earlier.operators}명 포함)</li><li>구매자 {facts.earlier.buyers}명 · 전체 주문 {facts.earlier.orders}건</li><li>결제 완료 {facts.earlier.paid}건 · 입금 대기 {facts.earlier.unpaid}건 · 환불 처리 중 {facts.earlier.refunding}건</li></ul>
      <p className={s.meta}>한 명이라도 구매자가 있으면 “기존 고객 내 서재”와 “기존 회원 로그인”을 끄지 마세요.</p></section>}
  </div>;
}
