import Link from 'next/link';
import type { OfferSaveState } from '@/app/[locale]/studio/offer-actions';
import { CopyButton } from '@/components/copy-button';
import { McpKeyForm, McpSettingsForm } from '@/components/studio-mcp-forms';
import { PendingButton } from '@/components/pending-button';
import { exactKst, shortKst } from '@/lib/admin/list';
import { listingIds } from '@/lib/commerce/listings';
import { moneyText } from '@/lib/commerce/offers';
import type { Catalogue, CheckRow } from '@/lib/mcp/products';
import { mcpAnswers, mcpChanges, mcpFlagLabels, mcpCheckState, mcpKeyState, mcpOff, mcpRefusals, mcpSettingsFrom, mcpToolNames, mcpUsage, type McpData } from '@/lib/mcp/studio';
import { toolNames } from '@/lib/mcp/tools';
import { isSet } from '@/lib/commerce/listings';
import s from '@/app/site.module.css';

export type McpActions = { save: (revision: number, previous: OfferSaveState, form: FormData) => Promise<OfferSaveState>; restore: (id: number, revision: number, form: FormData) => Promise<void>; addKey: (hash: string, label: string, days: number | null) => Promise<{ ok: true } | { ok: false; message: string }>;
  revoke: (id: number, form: FormData) => Promise<void>; check: (form: FormData) => Promise<void> };
export type McpPreview = { asked: Record<string, string>; answer: string | null };
type Props = { data: McpData | null; catalogue: Catalogue | null; address: string; place: string; saved?: string; preview: McpPreview; actions?: McpActions;
  /** Whether visitors see the assistant's number: another switch, in another place. `on` null: it could not be read. */ number?: { on: boolean | null; href: string } };
const When = ({ at }: { at: string }) => <time dateTime={at} title={exactKst(at)}>{shortKst(at)}</time>;
/** Long product names in a menu must not widen the page on a phone. */
const narrow = { gridTemplateColumns: 'minmax(0, 1fr)' };
const dollars = (minor: number | null) => (minor === null ? '확인 못 함' : moneyText(minor, 'USD', 'ko'));
const Rows = ({ rows }: { rows: CheckRow[] }) => <ul className={s.plainList}>{rows.map((row) => <li key={`${row.listing}|${row.option}`} data-mcp-differs><strong>{row.listing}{row.option && ` · ${row.option}`}</strong>: 여기 {dollars(row.site)}, 판매처 {row.result === 'missing' ? '없음' : dollars(row.store)}</li>)}</ul>;

/** Studio → 설정 → AI 고객상담 (migration 33). Null data: the database has no place for it yet. */
export function McpView({ data, catalogue, address, place, saved, preview, actions, number }: Props) {
  const newest = data?.settings[0], now = newest ? mcpSettingsFrom(newest.data) : mcpOff, can = data ? actions : undefined, keys = data?.keys ?? [], today = new Date(), active = keys.filter((key) => mcpKeyState(key, today) === 'active'), ending = active.filter((key) => key.expires_at && new Date(key.expires_at).getTime() - today.getTime() < 7 * 86_400_000), usage = mcpUsage(data?.days ?? []);
  const last = active.map((key) => key.last_used_at).filter((at) => at !== null).sort().at(-1) ?? null, versions = catalogue?.versions ?? [], paid = versions.filter((item) => item.kind !== 'free'), free = versions.filter((item) => item.kind === 'free');
  const priceOf = (row: CheckRow) => { const found = versions.find((item) => item.productId === row.listing && item.option === row.option); return found ? found.price?.minor ?? null : undefined; };
  const check = mcpCheckState(data?.check ?? null, priceOf), wrong = check.different.length + check.missing.length, answers = mcpAnswers(now, active.length), own = versions.filter((item) => item.goods), fromStore = versions.filter((item) => !item.goods), refusedOff = data?.refusals.find((row) => row.kind === 'off'), storePaid = paid.filter((item) => !item.goods), ownPaid = paid.filter((item) => item.goods), selling = (list: typeof paid) => list.filter((item) => item.sale === 'on_sale').length;
  return <>
    {data === null && <p className={s.note} role="status">아직 데이터베이스에 저장할 자리가 없어 쓸 수 없습니다 (마이그레이션 33 적용 전).</p>}
    {saved === 'settings' && <p className={s.note} role="status">저장했습니다. 다음 질문부터 바로 적용됩니다.</p>}{saved === 'revoked' && <p className={s.note} role="status">키를 폐기했습니다. 그 키로는 이제 아무것도 조회할 수 없습니다.</p>}{saved === 'checked' && <p className={s.note} role="status">판매처 페이지를 열어 가격을 비교했습니다.</p>}
    {wrong > 0 && <p className={s.note} role="note" data-mcp-wrong>판매처와 가격이 다르거나 판매처에서 찾지 못한 옵션이 <strong>{wrong}개</strong> 있습니다. AI는 이 옵션의 가격을 말하지 않습니다. <a href="#mcp-prices">비교 결과 보기</a></p>}
    <section className={s.studioSection} aria-labelledby="mcp-state" data-mcp-state={now?.enabled ? 'on' : 'off'}><h2 id="mcp-state" className={s.sectionTitle}>지금 상태</h2>
      <p className={s.meta}>AI 상담원이 통화 중에 공개된 상품 정보를 조회하는 통로입니다. 읽기만 할 수 있고, 상품을 고치거나 주문·회원 정보를 볼 수 없습니다. AI 상담 전화번호 공개와는 별개입니다.</p>
      <dl className={s.detailList}>
        <div><dt>조회 기능</dt><dd><span className={s.pill} data-tone={now?.enabled ? 'ok' : 'muted'}>{!now ? '설정을 읽을 수 없어 막음' : now.enabled ? '켜짐' : '꺼짐'}</span> · 읽기 전용</dd></div>
        <div data-mcp-answers={answers.length}><dt>지금 답하는 정보</dt><dd>{answers.length ? answers.map((flag) => mcpFlagLabels[flag].name).join(', ') : !now?.enabled ? '없음 (조회 전체가 꺼져 있습니다)' : !active.length ? '없음 (쓸 수 있는 연결 키가 없습니다)' : '없음 (아래 항목이 모두 꺼져 있습니다)'}</dd></div>
        {number && <div data-mcp-number={number.on === null ? 'unread' : number.on ? 'on' : 'off'}><dt>AI 상담 전화번호 공개</dt><dd>{number.on === null ? '확인하지 못함' : number.on ? '켜짐' : '꺼짐'} · <Link href={number.href}>판매자·고객지원에서 관리</Link></dd></div>}
        <div><dt>이 화면의 환경</dt><dd>{place}</dd></div>
        <div><dt>연결 키</dt><dd>{active.length ? `${active.length}개 사용 중` : '없음 (지금은 연결할 수 없습니다)'}{ending.map((key) => <span key={key.id} data-mcp-key-ending><br /><strong>{key.label}</strong> 키가 <When at={key.expires_at!} />에 만료됩니다. 계속 쓰려면 그 전에 새 키로 바꿔 주세요.</span>)}</dd></div>
        <div><dt>마지막 조회</dt><dd>{last ? <When at={last} /> : '기록 없음'}</dd></div>
        <div><dt>조회할 수 있는 상품</dt><dd>{catalogue ? <span data-mcp-counts>홈페이지 상품 {catalogue.sitePages}개<br />판매처 상품 페이지 {new Set(fromStore.map((item) => item.productId)).size}개{own.length > 0 && <>, Studio에서 등록한 상품 {new Set(own.map((item) => item.productId)).size}개</>}<br />판매처 옵션 {storePaid.length}개 (묶음 {storePaid.filter((item) => isSet(item.option)).length}개 포함, 판매 중 {selling(storePaid)}개){ownPaid.length > 0 && <>, Studio에서 등록한 유료 판본 {ownPaid.length}개 (판매 중 {selling(ownPaid)}개)</>}<br />무료 상품 {free.length}개{!catalogue.whole && <><br /><strong>Studio에서 등록한 상품은 지금 읽지 못했습니다</strong></>}</span> : '상품 정보를 읽지 못했습니다'}</dd></div>
        <div><dt>시행 중인 정책</dt><dd>{data ? `${data.policies.filter((row) => row.in_force && row.slug !== 'legal').length}/12종${data.policies.some((row) => row.in_force && row.slug === 'legal') ? ' + 일본 법정표시' : ''}` : '확인 못 함'}</dd></div>
        <div><dt>정보의 최신성</dt><dd>물을 때마다 데이터베이스에서 새로 읽습니다. 저장해 두는 사본이 없습니다.</dd></div>
        <div><dt>최근 31일 요청</dt><dd>{data ? `전체 ${usage.requests}번 = 정보 조회 ${usage.lookups}번 + 연결 확인 ${usage.requests - usage.lookups}번` : '확인 못 함'}<br /><span className={s.meta}>상담 전화 건수가 아닙니다. 한 통화에서 여러 번 조회할 수 있고, 조회 없이 끝난 통화는 세지 않습니다.</span></dd></div>
      </dl>
      {usage.byTool.length > 0 && <details className={s.notice}><summary>종류별 요청 수와 결과</summary><ul className={s.plainList}>{usage.byTool.map((row) => <li key={row.tool}>{mcpToolNames[row.tool] ?? row.tool}: {row.n}번</li>)}</ul><dl className={s.detailList} data-mcp-outcomes><div><dt>정상 처리</dt><dd>미수집</dd></div><div><dt>권한이 꺼져 거절</dt><dd>{refusedOff ? <>31일 안의 수는 미수집. 처음부터 지금까지 {refusedOff.n}번 이상, 마지막 <When at={refusedOff.last_at} /></> : '기록 없음'}</dd></div><div><dt>정보 없음</dt><dd>미수집</dd></div><div><dt>오류</dt><dd>미수집</dd></div></dl>
        <p className={s.meta}>요청 수는 답을 만들기 전에 세므로, 꺼진 항목을 물어 거절한 요청도 들어 있습니다. 질문 내용, 전화번호, 답변은 기록하지 않습니다.</p></details>}
      {(data?.refusals.length ?? 0) > 0 && <details className={s.notice} data-mcp-refusals><summary>거절한 요청</summary><ul className={s.plainList}>{data!.refusals.map((row) => <li key={row.kind}>{mcpRefusals[row.kind] ?? row.kind}: {row.n}번 이상, 마지막 <When at={row.last_at} /></li>)}</ul><p className={s.meta}>짧은 시간에 몰린 요청은 묶어서 셉니다. 서버나 데이터베이스가 멈춘 동안의 실패는 여기에 남지 않습니다.</p></details>}
    </section>
    <section className={s.studioSection} aria-labelledby="mcp-settings"><h2 id="mcp-settings" className={s.sectionTitle}>조회를 허용할 정보</h2>
      <McpSettingsForm key={newest?.id ?? 0} now={now ?? mcpOff} action={can?.save.bind(null, newest?.id ?? 0)} />
      {data && data.settings.length > 0 && <details className={s.notice} data-mcp-history><summary>변경 기록 {data.settings.length}개{data.settings.length === 20 ? ' (최근 것만)' : ''}</summary><ul className={s.plainList}>{data.settings.map((row, index) => { const own = mcpSettingsFrom(row.data), before = data.settings[index + 1] ? mcpSettingsFrom(data.settings[index + 1].data) : mcpOff;
        return <li key={row.id}><strong><When at={row.at} /></strong>{index === 0 && ' · 지금 설정'}{row.restored_from !== null && ` · ${row.restored_from}번 설정으로 되돌림`}<br />{own && before ? mcpChanges(before, own).join(', ') || '처음 상태와 같음' : '읽을 수 없음'}{row.note && <span className={s.meta}> · {row.note}</span>}
          {index > 0 && own && <form action={can?.restore.bind(null, row.id, newest!.id)} className={s.inline}><label><input type="checkbox" name="confirmed" required disabled={!can} /> 이때의 설정을 다시 씁니다</label><PendingButton size="xs" variant="default" disabled={!can}>되돌리기</PendingButton></form>}</li>; })}</ul></details>}
    </section>
    <section className={s.studioSection} aria-labelledby="mcp-keys"><h2 id="mcp-keys" className={s.sectionTitle}>연결 키</h2>
      <p className={s.meta}>한국AI통신이 이 서버에 접속할 때 쓰는 전용 키입니다. 관리자 계정이나 데이터베이스 키와는 관계가 없고, 이 조회 말고는 아무것도 열지 못합니다. 이 사이트에는 키를 확인하는 값만 저장됩니다.</p>
      <McpKeyForm add={can?.addKey} full={active.length >= 2} />
      {keys.length > 0 && <ul className={s.plainList}>{keys.map((key) => <li key={key.id} data-mcp-key-row={mcpKeyState(key, today)}><strong>{key.label}</strong> <span className={s.pill} data-tone={mcpKeyState(key, today) === 'active' ? 'ok' : 'muted'}>{{ active: '사용 중', expired: '만료됨', revoked: '폐기함' }[mcpKeyState(key, today)]}</span> · 만든 때 <When at={key.at} /> · {key.revoked_at ? <>폐기 <When at={key.revoked_at} /></> : key.last_used_at ? <>마지막 사용 <When at={key.last_used_at} /></> : '아직 쓰지 않음'}{!key.revoked_at && <> · {mcpKeyState(key, today) === 'expired' ? <strong>만료됨 <When at={key.expires_at!} /></strong> : key.expires_at ? <>만료 <When at={key.expires_at} /></> : '만료 없음'}</>}
        {!key.revoked_at && <form action={can?.revoke.bind(null, key.id)} className={s.inline}><label><input type="checkbox" name="confirmed" required disabled={!can} /> 이 키를 바로 못 쓰게 합니다</label><PendingButton size="xs" variant="default" disabled={!can}>폐기</PendingButton></form>}</li>)}</ul>}
      <details className={s.notice} data-mcp-connect><summary>한국AI통신 콘솔에 넣을 값</summary><dl className={s.detailList}>
        <div><dt>주소</dt><dd><code style={{ overflowWrap: 'anywhere' }}>{address}</code> <CopyButton value={address} label="주소" /></dd></div><div><dt>연결 방식</dt><dd>streamable_http</dd></div><div><dt>인증</dt><dd>bearer, 위에서 만든 키</dd></div>
        <div><dt>허용할 도구</dt><dd><code style={{ overflowWrap: 'anywhere' }}>{toolNames.join(', ')}</code> <CopyButton value={toolNames.join('\n')} label="도구 이름" /></dd></div><div><dt>연결 실패 시</dt><dd>continue (통화는 계속)</dd></div></dl></details>
    </section>
    <section className={s.studioSection} aria-labelledby="mcp-prices"><h2 id="mcp-prices" className={s.sectionTitle}>판매처 가격과 비교</h2>
      {own.length > 0 && <p className={s.meta}>Studio에서 등록한 상품은 이 비교에 들어가지 않습니다. 등록할 때 확인한 가격으로 답합니다.</p>}
      <p className={s.meta}>Gumroad 공개 상품 페이지 11개를 한 번씩 열어 이 사이트의 가격과 비교합니다. 다른 가격이 나오면 AI는 그 상품의 가격을 말하지 않고 확인이 필요하다고 답합니다. Gumroad에서 가격을 바꾼 뒤에 눌러 주세요.</p>
      {data?.check ? <><p data-mcp-check>마지막 비교 <When at={data.check.at} />: 같음 {check.same}개, 다름 <strong>{check.different.length}개</strong>, 판매처에 없음 <strong>{check.missing.length}개</strong>, 확인 못 함 {check.unknown}개{check.changed > 0 && `, 비교한 뒤 여기 가격이 바뀜 ${check.changed}개`}</p><Rows rows={[...check.different, ...check.missing]} /></> : <p data-mcp-check="none">아직 비교하지 않았습니다. 같은지 다른지 알 수 없습니다.</p>}
      <form action={can?.check}><PendingButton variant="default" disabled={!can}>지금 비교하기</PendingButton></form>
    </section>
    <section className={s.studioSection} aria-labelledby="mcp-preview"><h2 id="mcp-preview" className={s.sectionTitle}>답변 미리보기</h2>
      <p className={s.meta}><strong>모의 조회입니다.</strong> 실제 상담이 아니며 전화와 한국AI통신에 연결하지 않고, 요청 수에도 넣지 않습니다. AI 상담원이 받을 답을 그대로 보여 줍니다. AI가 실제로 어떻게 말하는지는 전화로 확인해야 합니다.</p>
      <form method="get" className={s.listingForm} style={narrow} data-mcp-preview-form>
        <label style={narrow}>무엇을<select className={s.input} style={{ width: '100%' }} name="tool" defaultValue={preview.asked.tool ?? 'get_product_price'}>{toolNames.map((name) => <option key={name} value={name}>{mcpToolNames[name]}</option>)}</select></label>
        <label style={narrow}>어떤 설정으로<select className={s.input} style={{ width: '100%' }} name="as" defaultValue={preview.asked.as === 'now' ? 'now' : 'on'}><option value="on">모두 켰을 때</option><option value="now">지금 저장된 설정</option></select></label>
        <label style={narrow}>고객의 언어<select className={s.input} style={{ width: '100%' }} name="siteLanguage" defaultValue={preview.asked.siteLanguage ?? 'ko'}><option value="ko">한국어</option><option value="en">영어와 그 밖의 언어</option><option value="ja">일본어</option></select></label>
        <label style={narrow}>고객이 말한 상품 (선택)<input className={s.input} style={{ width: '100%' }} name="query" maxLength={120} autoComplete="off" defaultValue={preview.asked.query ?? ''} placeholder="예: 5년 만년형 다이어리" /></label>
        <label style={narrow}>상품 (상품 정보와 구매 안내에 필요)<select className={s.input} style={{ width: '100%' }} name="productId" defaultValue={preview.asked.productId ?? ''}><option value="">고르지 않음</option>{listingIds.map((id) => <option key={id} value={id}>{versions.find((item) => item.productId === id)?.storeTitle ?? id}</option>)}{[...new Map(own.map((item) => [item.productId, item])).values()].map((item) => <option key={item.productId} value={item.productId}>{item.goods!.title} (Studio 등록)</option>)}</select></label>
        <label style={narrow}>정책 (정책에만)<select className={s.input} style={{ width: '100%' }} name="policy" defaultValue={preview.asked.policy ?? 'refund'}><option value="refund">환불 정책</option><option value="license">이용 라이선스</option><option value="terms">이용약관</option><option value="privacy">개인정보 처리방침</option><option value="japan_disclosure">일본 법정표시</option></select></label>
        <PendingButton variant="default">답변 보기</PendingButton></form>
      {preview.answer && <p className={s.meta} data-mcp-mock>모의 조회 결과 · {preview.asked.as === 'now' ? '지금 저장된 설정' : '모두 켰을 때'}</p>}
      {preview.answer && <pre className={s.previewFrame} style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }} tabIndex={0} aria-label="AI 상담원이 받을 답" data-mcp-answer>{preview.answer}</pre>}
    </section>
  </>;
}
