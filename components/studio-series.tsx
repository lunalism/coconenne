'use client';

import { Button, Checkbox, TextInput } from '@mantine/core';
import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition } from 'react';
import { applySeriesPrices, setSeriesMembers, type SeriesResult } from '@/app/[locale]/studio/products/actions';
import { approvedDiaryPrices, choiceText, parsePriceTable, pricePreview, reviewSeries, type StudioDiary } from '@/lib/admin/series';
import { won } from '@/lib/catalog';
import { durationLabel } from '@/lib/commerce/diary';
import { knownSeries } from '@/lib/commerce/diary-series';
import s from '@/app/site.module.css';

const money = (value: number | null) => (value === null ? '없음' : won(value));
const statusText: Record<string, string> = { draft: '준비 중', published: '공개', archived: '보관' };

/**
 * Diary series in Studio (DEC-069). Membership: the operator selects exact candidates (complete, fitting and
 * unique; never by category alone) and confirms. Prices: one price per duration, previewed per product with
 * current and new values; applying sends what was previewed, and the database refuses if anything changed
 * since. Nothing here publishes a product or touches files, notices, accounts or orders.
 */
export function StudioSeries({ series, products, scope, part = 'all' }: { series: string; products: StudioDiary[]; scope?: readonly string[];
  /** A batch page shows membership and prices in separate tabs. */
  part?: 'all' | 'members' | 'prices' }) {
  const router = useRouter();
  const spec = knownSeries[series];
  // A batch page (DEC-070) passes its own products as the scope: only they are offered as candidates; duplicates
  // are still checked against every diary, and prices still cover every member of the series (as the database requires).
  const review = useMemo(() => {
    const all = reviewSeries(products, series);
    if (!scope) return all;
    const mine = new Set(scope);
    return { ...all, candidates: all.candidates.filter((p) => mine.has(p.slug)), blocked: all.blocked.filter((b) => mine.has(b.product.slug)) };
  }, [products, series, scope]);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [dropping, setDropping] = useState<Set<string>>(new Set());
  const [membersChecked, setMembersChecked] = useState(false);
  const [dropChecked, setDropChecked] = useState(false);
  const [table, setTable] = useState<Record<string, string>>(() =>
    Object.fromEntries(spec.durations.map((entry) => [String(entry.months), String(approvedDiaryPrices[entry.months] ?? '')])));
  const [priceChecked, setPriceChecked] = useState(false);
  const parsed = parsePriceTable(table);
  const preview = pricePreview(review.members, parsed.prices);

  const run = (call: () => Promise<SeriesResult>, done: (changed: number) => string) => start(async () => {
    setResult(null);
    const outcome = await call().catch(() => ({ ok: false as const, code: 'CN_UNKNOWN', message: '처리 결과를 확인하지 못했습니다. 같은 내용으로 다시 시도해도 안전합니다.' }));
    if (outcome.ok) {
      setResult({ kind: 'ok', text: done(outcome.changed) });
      setPicked(new Set()); setDropping(new Set()); setMembersChecked(false); setDropChecked(false); setPriceChecked(false);
      router.refresh();
    } else setResult({ kind: 'error', text: outcome.message });
  });
  const toggle = (set: Set<string>, slug: string) => { const next = new Set(set); if (next.has(slug)) next.delete(slug); else next.add(slug); return next; };

  const mine = new Set(scope ?? []);
  const inScope = (slug: string) => !scope || mine.has(slug);
  const outside = preview.rows.filter((row) => !inScope(row.slug));
  const outsideChanges = outside.filter((row) => row.change).length;
  const tag = (slug: string) => (scope ? <span className={s.scopeTag} data-inside={inScope(slug) || undefined}>{inScope(slug) ? '이 묶음' : '묶음 밖'}</span> : null);

  return <div className={s.studioBody}>
    {result && <p className={s.callout} data-tone={result.kind === 'error' ? 'error' : 'ok'} role={result.kind === 'error' ? 'alert' : 'status'}>{result.text}</p>}
    {part !== 'prices' && <section aria-labelledby="series-members" className={s.studioSection}>
      <h2 id="series-members" className={s.sectionTitle}>{part === 'all' ? '1. ' : ''}시리즈 구성 <span className={s.scope}>{spec.name} ({series})</span></h2>
      <ul className={s.tallies} aria-label="시리즈 구성 요약">
        <li className={s.tally} data-tone="neutral"><span className={s.tallyLabel}>시리즈 전체 소속</span><strong>{review.members.length}</strong><span className={s.tallyDetail}>{scope ? `이 묶음 ${review.members.filter((p) => inScope(p.slug)).length}` : '모든 상품'}</span></li>
        <li className={s.tally} data-tone={review.candidates.length ? 'warn' : 'ok'}><span className={s.tallyLabel}>{scope ? '이 묶음의 후보' : '넣을 수 있는 후보'}</span><strong>{review.candidates.length}</strong><span className={s.tallyDetail}>선택해야 들어감</span></li>
        <li className={s.tally} data-tone={review.blocked.length ? 'block' : 'ok'}><span className={s.tallyLabel}><span aria-hidden="true">{review.blocked.length ? '✕ ' : '✓ '}</span>확인 필요</span><strong>{review.blocked.length}</strong><span className={s.tallyDetail}>정보가 모자라거나 겹침</span></li>
      </ul>
      <p className={s.meta}>{scope ? '후보는 이 묶음의 다이어리만 보여 줍니다. ' : ''}분류만으로는 넣지 않습니다. 기간·날짜 형식·색상이 모두 있고 시리즈 구성에 맞으며, 같은 선택지의 다른 상품이 없는 다이어리만 후보입니다. 고객 화면에는 공개된 상품만 선택지로 나옵니다. 시리즈에 넣어도 가격·공개·파일은 바뀌지 않습니다.</p>
      {review.candidates.length > 0 && <>
        <div className={s.runActions}>
          <Button size="xs" variant="default" disabled={pending} onClick={() => { setPicked(new Set(review.candidates.map((p) => p.slug))); setMembersChecked(false); }}>후보 {review.candidates.length}개 모두 선택</Button>
          <Button size="xs" variant="subtle" color="gray" disabled={pending || picked.size === 0} onClick={() => { setPicked(new Set()); setMembersChecked(false); }}>선택 해제</Button>
          <span className={s.meta} role="status">시리즈에 넣을 상품 {picked.size}개 선택</span>
        </div>
        <ul className={s.cardList} aria-label="시리즈 후보">{review.candidates.map((p) => <li key={p.slug}>
          <Checkbox aria-label={`${p.slug} 선택`} checked={picked.has(p.slug)} disabled={pending}
            onChange={() => { setPicked((set) => toggle(set, p.slug)); setMembersChecked(false); }} />
          <span className={s.cardMain}><strong className={s.clamp2}>{p.title}</strong><span className={s.cellNote}>{p.slug} · {choiceText(p)}</span></span>
          <span className={s.cardSide}>{statusText[p.status] ?? p.status} · {money(p.price_krw)}</span>
        </li>)}</ul>
        {picked.size > 0 && <div className={s.callout} data-tone="info" aria-label="시리즈 넣기 확인">
          <p><strong>적용 범위: 선택한 {picked.size}개 상품만</strong> ‘{spec.name}’에 들어갑니다. 가격·공개·파일은 바뀌지 않습니다.</p>
          <Checkbox label={`선택한 ${picked.size}개 상품이 ‘${spec.name}’의 판이 맞는지 확인했습니다 (가격·공개·파일은 바뀌지 않음)`}
            checked={membersChecked} disabled={pending} onChange={(event) => setMembersChecked(event.currentTarget.checked)} />
          <div><Button size="xs" disabled={pending || !membersChecked} loading={pending}
            onClick={() => run(() => setSeriesMembers(series, [...picked], []), (n) => (n ? `${n}개 상품을 시리즈에 넣었습니다.` : '이미 모두 시리즈에 들어 있어 바뀐 것이 없습니다.'))}>{picked.size}개를 시리즈에 넣기</Button></div>
        </div>}
      </>}
      {review.blocked.length > 0 && <details className={s.disclosure} open={review.blocked.length <= 10}>
        <summary>확인 필요 {review.blocked.length}개 <span className={s.meta}>시리즈에 넣거나 가격을 정하기 전에 고칠 것</span></summary>
        <ul className={s.issueList} data-tone="block" aria-label="시리즈 확인 필요">{review.blocked.map(({ product, reasons }) =>
          <li key={product.slug}><span aria-hidden="true">✕ </span><code>{product.slug}</code> {product.title} — {reasons.join(' · ')}</li>)}</ul>
      </details>}
      {review.members.length > 0 && <details className={s.disclosure}>
        <summary>속한 상품 {review.members.length}개 보기·빼기{scope ? <span className={s.meta}> 시리즈 전체 (묶음 밖 포함)</span> : null}</summary>
        <ul className={s.fileList} aria-label="시리즈에 속한 상품">{review.members.map((p) => <li key={p.slug}>
          <Checkbox size="xs" aria-label={`${p.slug} 시리즈에서 빼기 선택`} label={<><code>{p.slug}</code> {choiceText(p)} · {statusText[p.status] ?? p.status} {tag(p.slug)}</>}
            checked={dropping.has(p.slug)} disabled={pending} onChange={() => { setDropping((set) => toggle(set, p.slug)); setDropChecked(false); }} />
        </li>)}</ul>
        {dropping.size > 0 && <>
          <Checkbox label={`선택한 ${dropping.size}개를 시리즈에서 뺍니다. 고객 화면의 선택지에서 빠지고, 상품 자체·주소·가격·주문은 그대로입니다.`}
            checked={dropChecked} disabled={pending} onChange={(event) => setDropChecked(event.currentTarget.checked)} />
          <div><Button size="xs" color="red" variant="light" disabled={pending || !dropChecked}
            onClick={() => run(() => setSeriesMembers(series, [], [...dropping]), (n) => `${n}개 상품을 시리즈에서 뺐습니다.`)}>{dropping.size}개를 시리즈에서 빼기</Button></div>
        </>}
      </details>}
    </section>}

    {part !== 'members' && <section aria-labelledby="series-prices" className={s.studioSection}>
      <h2 id="series-prices" className={s.sectionTitle}>{part === 'all' ? '2. ' : ''}기간별 가격 <span className={s.scope}>시리즈에 속한 모든 상품 · 새 주문부터</span></h2>
      {scope && <p className={s.callout} data-tone="warn" role="note"><strong>이 가격표는 묶음이 아니라 시리즈 전체에 적용됩니다.</strong> 대상 {preview.rows.length}개 가운데 이 묶음 밖의 상품이 {outside.length}개{outsideChanges ? `이고, 그중 ${outsideChanges}개의 가격이 바뀝니다` : ' 있습니다'}. 아래 미리보기에 실제로 바뀌는 상품을 모두 보여 줍니다.</p>}
      <p className={s.meta}>승인된 가격으로 채워 두었습니다. 색상과 날짜 형식에 관계없이 기간마다 같은 가격입니다. ‘적용’을 누르기 전에는 아무것도 바뀌지 않고,
        적용해도 공개 상태·파일·안내·입금 계좌·기존 주문의 금액은 바뀌지 않습니다.</p>
      <div className={s.priceGrid}>{spec.durations.map((entry) => <TextInput key={entry.months} label={`${durationLabel(entry.months)} (원)`} inputMode="numeric"
        value={table[String(entry.months)] ?? ''} disabled={pending}
        onChange={(event) => { const value = event.currentTarget.value; setTable((all) => ({ ...all, [String(entry.months)]: value })); setPriceChecked(false); }} />)}</div>
      {parsed.errors.length > 0 && <ul className={s.issueList} data-tone="block" role="alert">{parsed.errors.map((text) => <li key={text}><span aria-hidden="true">✕ </span>{text}</li>)}</ul>}
      {review.members.length === 0 ? <p className={s.meta}>시리즈에 속한 상품이 없어 가격을 적용할 대상이 없습니다.{scope ? ' ‘시리즈·옵션’에서 먼저 상품을 넣으세요.' : ''}</p> : <>
        <ul className={s.tallies} role="status" aria-label="가격 미리보기 요약">
          <li className={s.tally} data-tone="neutral"><span className={s.tallyLabel}>대상 (시리즈 전체)</span><strong>{preview.rows.length}</strong>{scope && <span className={s.tallyDetail}>이 묶음 {preview.rows.length - outside.length} · 묶음 밖 {outside.length}</span>}</li>
          <li className={s.tally} data-tone={preview.changes ? 'warn' : 'ok'}><span className={s.tallyLabel}>바뀜</span><strong>{preview.changes}</strong>{scope && <span className={s.tallyDetail}>묶음 밖 {outsideChanges}</span>}</li>
          <li className={s.tally} data-tone="ok"><span className={s.tallyLabel}>그대로</span><strong>{preview.unchanged}</strong></li>
          {preview.missing.length > 0 && <li className={s.tally} data-tone="block"><span className={s.tallyLabel}><span aria-hidden="true">✕ </span>가격 없는 기간의 상품</span><strong>{preview.missing.length}</strong><span className={s.tallyDetail}>적용할 수 없음</span></li>}
        </ul>
        <ul className={s.cardList} aria-label="가격 미리보기">{preview.rows.map((row) => <li key={row.slug} data-change={row.change || undefined}>
          <span className={s.cardMain}><strong className={s.clamp2}>{row.title}</strong><span className={s.cellNote}>{row.slug} · {row.choice} · {statusText[row.status] ?? row.status} {tag(row.slug)}</span></span>
          <span className={s.cardSide}>{money(row.current)} → {row.proposed === null ? <span role="note">✕ 가격 없음</span> : row.change ? <strong>{won(row.proposed)}</strong> : `${won(row.proposed)} (그대로)`}</span>
        </li>)}</ul>
        {preview.changes > 0 && preview.missing.length === 0 && parsed.errors.length === 0 && <div className={s.callout} data-tone="info" aria-label="가격 적용 확인">
          <p><strong>적용 범위: 시리즈 전체 {preview.rows.length}개 중 {preview.changes}개의 가격이 바뀝니다{scope ? ` (묶음 밖 ${outsideChanges}개 포함)` : ''}.</strong></p>
          <Checkbox label={`위 ${preview.rows.length}개 상품 가운데 ${preview.changes}개의 가격 변경을 확인했습니다`} checked={priceChecked} disabled={pending}
            onChange={(event) => setPriceChecked(event.currentTarget.checked)} />
          <div><Button size="xs" disabled={pending || !priceChecked} loading={pending}
            onClick={() => run(() => applySeriesPrices(series, Object.fromEntries(Object.entries(parsed.prices).map(([k, v]) => [k, v])), preview.expected),
              (n) => (n ? `${n}개 상품의 가격을 바꿨습니다. 공개 상태와 기존 주문은 그대로입니다.` : '이미 모두 이 가격이어서 바뀐 것이 없습니다.'))}>가격 {preview.changes}개 적용</Button></div>
        </div>}
        {preview.changes === 0 && preview.missing.length === 0 && <p className={s.check}>✓ 모든 상품이 이미 이 가격입니다.</p>}
      </>}
    </section>}
  </div>;
}
