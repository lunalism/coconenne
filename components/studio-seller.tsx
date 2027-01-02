'use client';

import { Button, TextInput } from '@mantine/core';
import { useActionState, useEffect, useRef, useState } from 'react';
import { PendingButton } from '@/components/pending-button';
import { SellerDetails, SellerFooterLines, SupportContact } from '@/components/seller-info';
import { exactKst } from '@/lib/admin/list';
import { aiContact, type AiSupport } from '@/lib/commerce/ai-support';
import { errorMessage } from '@/lib/commerce/errors';
import {
  changedSeller, hasAnySeller, isLanguageKey, joinLanguages, languageSources, looksMade, sellerGaps, parseSeller, pendingKeys, pendingLabel, sellerFieldError, sellerFields, sellerKeys,
  type SellerHistoryRow, type SellerKey, type SellerSaveState, type SellerValues,
} from '@/lib/commerce/seller';
import s from '@/app/site.module.css';

export type SellerSettingsResult = { ok: true; values: SellerValues; revision: number; updated_at: string | null;
  /** Migration 18; absent before it. */
  history?: SellerHistoryRow[] } | { ok: false; code: string };
type SaveAction = (state: SellerSaveState, form: FormData) => Promise<SellerSaveState>;

const asDraft = (values: SellerValues) => Object.fromEntries(sellerKeys.map((key) => [key, values[key] ?? ''])) as Record<SellerKey, string>;
// The texts per language as typed (a space at the end stays while typing); saving trims.
const typedParts = (value: string) => { const parts = value.split('|'); return parts.length === 3 ? parts.map((part, n) => part.slice(n ? 1 : 0, n < 2 ? -1 : undefined)) : [value, '', '']; };
const names = (keys: readonly SellerKey[]) => keys.map((key) => sellerFields[key].label.replace(' (선택)', '')).join(', ');

// Width per field: names and the address full width, numbers short, the rest in between.
const size: Record<SellerKey, string> = {
  business_name: s.sellerFull, representative: s.sellerFull, business_number: s.sellerShort, mail_order_number: s.sellerShort,
  registration_authority: s.sellerShort, address: s.sellerFull, support_phone: s.sellerShort, support_email: s.sellerLong,
  support_hours: s.sellerFull, confirmation_timing: s.sellerFull,
  business_name_en: s.sellerFull, representative_en: s.sellerFull, address_en: s.sellerFull, closed_days: s.sellerFull,
  business_name_ja: s.sellerFull, representative_ja: s.sellerFull, address_ja: s.sellerFull,
  privacy_officer: s.sellerShort, privacy_phone: s.sellerShort, privacy_email: s.sellerLong,
};
const groups: { title: string; keys: SellerKey[] }[] = [
  { title: '사업자 정보', keys: ['business_name', 'representative', 'business_number', 'mail_order_number', 'registration_authority', 'address'] },
  { title: '고객 지원', keys: ['support_phone', 'support_email', 'support_hours', 'closed_days', 'confirmation_timing'] },
  { title: '영문 표기', keys: ['business_name_en', 'representative_en', 'address_en'] },
  { title: '일본어 표기', keys: ['business_name_ja', 'representative_ja', 'address_ja'] },
  { title: '개인정보 문의처', keys: ['privacy_officer', 'privacy_email', 'privacy_phone'] },
];

/**
 * Studio → 설정 → 판매자·고객지원. Renders what it is given and authorizes nothing: the /studio page passes
 * public.studio_seller_settings() after requireAdmin(), and the save action re-checks full Studio
 * authorization in the server action and in SQL. The preview shows the draft exactly as customers would
 * see it, but nothing typed here is public until “공개 정보 저장” succeeds. The local review copy passes
 * synthetic values and no action (everything disabled).
 */
export function SellerSettingsView({ result, action, pending: announced, savePending, hosting = null, ai = null, live = false }: { result: SellerSettingsResult; action?: SaveAction;
  /** What else the footer prints, as saved in its own place. */ hosting?: string | null; ai?: AiSupport | null; /** This is the real site, not a test copy. */ live?: boolean;
  /** Empty details shown as “(준비중)” (migration 22); absent before it. */
  pending?: readonly string[]; savePending?: (form: FormData) => Promise<void> }) {
  const [state, formAction, pending] = useActionState<SellerSaveState, FormData>(action ?? (async (current) => current), { status: 'idle' });
  const initial = result.ok ? result.values : null;
  const [saved, setSaved] = useState<SellerValues | null>(initial);
  const [revision, setRevision] = useState(result.ok ? result.revision : 0);
  const [draft, setDraft] = useState<Record<SellerKey, string>>(() => asDraft(initial ?? parseSeller({}).values));
  const [savedAt, setSavedAt] = useState(result.ok ? result.updated_at : null);
  const [touched, setTouched] = useState<Partial<Record<SellerKey, boolean>>>({});
  const [reviewing, setReviewing] = useState(false);
  const [language, setLanguage] = useState<'ko' | 'en' | 'ja'>('ko'), [narrow, setNarrow] = useState(false);
  const reviewTitle = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (reviewing) reviewTitle.current?.focus(); }, [reviewing]);

  useEffect(() => {
    if (state.status !== 'idle') setReviewing(false);
    if (state.status === 'saved' || state.status === 'unchanged') {
      setSaved(state.values);
      setRevision(state.revision);
      setDraft(asDraft(state.values));
      setTouched({});
      if (state.status === 'saved') setSavedAt(state.updated_at);
    }
    if (state.status === 'invalid') setTouched(Object.fromEntries(sellerKeys.map((key) => [key, true])));
  }, [state]);

  if (!result.ok || !saved) {
    return <div className={s.studioBody}><p className={s.note} role="alert">
      판매자·고객지원 정보를 불러오지 못했습니다 ({result.ok ? 'unknown' : result.code}). 마이그레이션 9가 적용되었는지 확인해 주세요. 사이트의 나머지 화면은 판매자 정보 없이 그대로 동작합니다.
    </p></div>;
  }
  const disabled = !action;
  const parsed = parseSeller(draft);
  const preview = parsed.values;
  const invalid = sellerKeys.filter((key) => sellerFieldError(key, preview[key]));
  const previewValid = { ...preview, ...Object.fromEntries(invalid.map((key) => [key, null])) } as SellerValues;
  const pendingChanges = changedSeller(preview, saved);
  const missing = sellerGaps(saved), made = sellerKeys.filter((key) => looksMade(key, saved[key]));
  const serverErrors = state.status === 'invalid' ? state.errors : {};
  // The preview is the draft. Say whether that equals what customers see now (saved) or not yet (unsaved edits).
  const previewState = pendingChanges.length > 0 ? 'draft' : hasAnySeller(saved) ? 'public' : 'empty';
  const previewScope = previewState === 'draft'
    ? `저장 전 미리보기 · 바뀐 ${pendingChanges.length}개 항목은 아직 공개되지 않음`
    : previewState === 'public' ? '현재 공개 중인 내용 · 저장된 정보와 같습니다'
      : '공개된 판매자 정보 없음 · 고객에게는 “판매자 정보 준비 중”으로 보입니다';
  const fieldError = (key: SellerKey) => serverErrors[key] ?? (touched[key] ? sellerFieldError(key, preview[key]) : null) ?? undefined;

  return <div className={s.studioBody}>
    {state.status === 'saved' && <p className={s.note} role="status">공개 정보를 저장했습니다. 바뀐 항목: {names(state.changed)}. 사이트 하단과 주문 화면에 바로 반영됩니다.</p>}
    {state.status === 'unchanged' && <p className={s.note} role="status">바뀐 항목이 없어 저장할 내용이 없었습니다.</p>}
    {state.status === 'invalid' && <p className={s.note} role="alert">형식을 확인할 항목이 있습니다: {names(Object.keys(state.errors) as SellerKey[])}. 아무것도 저장되지 않았습니다.</p>}
    {/* A failed save rolled back in SQL: say so for every code (the CN_SELLER_* messages already do). */}
    {state.status === 'error' && <p className={s.note} role="alert">{state.code.startsWith('CN_SELLER_') && errorMessage(state.code)
      ? errorMessage(state.code) : `저장하지 못했습니다. ${errorMessage(state.code) ?? ''} 아무것도 저장되지 않았습니다. (${state.code})`}</p>}
    <p className={s.meta}>
      아래 항목은 <strong>모두 공개 정보</strong>입니다. ‘공개 정보 저장’을 누르면 사이트 하단, 주문 화면, 주문 상세의 문의 안내에 바로 표시됩니다.
      저장해도 상품 공개, 구매·다운로드 안내 활성화, 가격과 입금 계좌는 바뀌지 않습니다. 고객이 이미 동의한 구매 안내 문구와 주문 기록도 그대로입니다.
    </p>
    {!saved.support_phone && <div className={s.note} role="note" data-phone-missing>
      <strong>판매 준비 미완료 · 사업용 전화번호가 없습니다</strong>
      <p>인터넷 판매자는 전화번호를 표시해야 합니다. 번호가 정해지면 아래 ‘고객 문의 전화’에 적어 주세요. 저장하기 전까지 고객 화면에는 {announced?.includes('support_phone') ? '“전화 (준비중)”으로 나옵니다' : '전화 항목이 나오지 않습니다'}.</p></div>}
    {!saved.mail_order_number && <div className={s.note} role="note" data-mail-order-missing>
      <strong>통신판매업 신고번호가 없습니다</strong>
      <p>신고증에 적힌 번호를 아래 ‘통신판매업 신고번호’에 그대로 적어 주세요. 저장하면 한국어, 영어, 일본어 화면 하단에 번호와 공정거래위원회 확인 링크가 함께 나옵니다.</p></div>}
    {missing.length > 0
      ? <p className={s.meta} data-missing>아직 입력하지 않은 필수 공개 항목: <span className={s.missingValue}>{names(missing)}</span></p>
      : <p className={s.meta}>필수 공개 항목을 모두 입력했습니다.</p>}
    {made.length > 0 && <p className={s.note} role="note" data-seller-made>시험용으로 보이는 값이 있습니다: {names(made)}. {live ? '운영 사이트에는 실제 정보를 입력해 주세요.' : '시험 사이트에서는 그대로 두어도 됩니다.'} 판매 준비에서는 완료로 세지 않습니다.</p>}
    {!live && <p className={s.meta} data-seller-place>여기는 시험용 화면입니다. 여기에 저장한 내용은 운영 사이트의 정보가 아닙니다.</p>}
    <div className={s.sellerLayout}>
      <form action={formAction} className={s.stack} aria-busy={pending || undefined} noValidate>
        <input type="hidden" name="revision" value={revision} />
        {groups.map((group) => <fieldset key={group.title} className={s.sellerGroup} disabled={disabled}>
          <legend className={s.sectionTitle}>{group.title}</legend>
          <div className={s.sellerGrid}>
            {group.keys.map((key) => isLanguageKey(key) ? <div key={key} className={`${size[key]} ${s.sellerGrid}`} role="group" aria-label={sellerFields[key].label} data-languages={key}>
              <input type="hidden" name={key} value={draft[key]} />
              {(['한국어', '영어', '일본어'] as const).map((name, n) => <TextInput key={name} className={s.sellerFull} value={typedParts(draft[key])[n]} lang={['ko', 'en', 'ja'][n]}
                label={<>{sellerFields[key].label.replace(' (선택)', '')} · {name} <span className={s.publicTag}>공개</span></>}
                description={n === 0 ? `${sellerFields[key].hint}. 세 언어를 합쳐 ${sellerFields[key].max}자까지` : n === 1 ? '비우면 영어 화면에 한국어가 나옵니다' : '비우면 일본어 화면에 영어가 나옵니다'}
                error={n === 0 ? fieldError(key) : undefined} autoComplete="off" spellCheck={false}
                onChange={(event) => { const value = event.currentTarget.value; setReviewing(false); setDraft((current) => { const parts = typedParts(current[key]); parts[n] = value; return { ...current, [key]: joinLanguages(parts) }; }); }}
                onBlur={() => setTouched((current) => ({ ...current, [key]: true }))} />)}
            </div> : <TextInput key={key} className={size[key]} name={key} value={draft[key]}
              label={<>{sellerFields[key].label} <span className={s.publicTag}>공개</span></>}
              description={sellerFields[key].example ? `${sellerFields[key].hint} · 예 ${sellerFields[key].example}` : sellerFields[key].hint}
              error={fieldError(key)} maxLength={sellerFields[key].max + 20} autoComplete="off" spellCheck={false}
              inputMode={key === 'business_number' || key.endsWith('_phone') ? 'tel' : key.endsWith('_email') ? 'email' : undefined}
              onChange={(event) => { const value = event.currentTarget.value; setReviewing(false); setDraft((current) => ({ ...current, [key]: value })); }}
              onBlur={() => setTouched((current) => ({ ...current, [key]: true }))} />)}
          </div>
        </fieldset>)}
        <div className={s.sellerActions}>
          {/* A change that can be saved is shown before and after first. Without one, saving only reports that. */}
          {pendingChanges.length > 0 && invalid.length === 0 && !reviewing
            ? <Button type="button" disabled={disabled} onClick={() => setReviewing(true)}>변경 내용 확인</Button>
            : !reviewing && <PendingButton disabled={disabled} pendingLabel="저장 중…">공개 정보 저장</PendingButton>}
          <span className={s.meta} role="status" aria-live="polite">
            {pendingChanges.length > 0 ? `저장하지 않은 변경 ${pendingChanges.length}개 · 아직 고객에게 보이지 않습니다` : '저장된 내용과 같습니다'}
          </span>
        </div>
        {reviewing && <section className={`${s.card} ${s.diffList}`} aria-labelledby="seller-review" data-seller-review>
          <h2 id="seller-review" ref={reviewTitle} tabIndex={-1} className={s.sectionTitle}>저장하기 전에 확인해 주세요</h2>
          <SellerDiff changed={pendingChanges} before={saved} after={preview} />
          <p className={s.meta}>저장하면 사이트 하단, 정책, 주문 화면에 바로 공개됩니다.</p>
          <div className={s.inline}><PendingButton disabled={disabled} pendingLabel="저장 중…">공개 정보 저장</PendingButton>
            <Button type="button" variant="default" disabled={pending} onClick={() => setReviewing(false)}>계속 고치기</Button></div>
        </section>}
        {disabled && <p className={s.meta}>검토용 합성 화면에서는 저장되지 않습니다.</p>}
      </form>
      <section aria-labelledby="seller-preview" className={s.sellerPreview}>
        <h2 id="seller-preview" className={s.sectionTitle}>고객에게 보이는 모습 <span className={s.scope} data-preview-state={previewState}>{previewScope}</span></h2>
        {invalid.length > 0 && <p className={s.cellNote} data-tone="danger">형식을 확인할 항목은 미리보기에서 뺐습니다: {names(invalid)}</p>}
        <div className={s.previewFrame}>
          <h3 className={s.drawerSub}>주문 화면 · 판매자 정보 · 문의</h3>
          <SellerDetails values={previewValid} missing />
          <SupportContact values={previewValid} confirmation />
        </div>
        <div className={s.previewFrame}>
          <h3 className={s.drawerSub}>사이트 하단</h3>
          <div className={s.refundTabs} role="group" aria-label="미리보기 언어">{(['ko', 'en', 'ja'] as const).map((item) => <Button key={item} type="button" size="compact-sm"
            variant={language === item ? 'light' : 'default'} aria-pressed={language === item} onClick={() => setLanguage(item)}>{{ ko: '한국어 화면', en: '영어 화면', ja: '일본어 화면' }[item]}</Button>)}</div>
          <div className={s.refundTabs} role="group" aria-label="미리보기 너비">{[false, true].map((item) => <Button key={String(item)} type="button" size="compact-sm" variant={narrow === item ? 'light' : 'default'} aria-pressed={narrow === item}
            onClick={() => setNarrow(item)}>{item ? '휴대전화 너비' : '넓은 화면'}</Button>)}</div>
          <div lang={language} data-footer-preview={language} data-width={narrow ? 'phone' : 'wide'} style={narrow ? { maxWidth: 320 } : undefined}><SellerFooterLines values={previewValid} pending={announced} locale={language} hosting={hosting} ai={aiContact(ai, language)} /></div>
          <p className={s.meta}>AI 상담과 호스팅 업체는 각 화면에 저장된 값입니다. {ai?.visible ? 'AI 상담 번호는 공개 중입니다.' : 'AI 상담 번호는 공개하지 않아 나오지 않습니다.'}{!hosting && ' 호스팅 업체는 저장된 값이 없습니다.'}</p>
        </div>
        <div className={s.previewFrame} data-language-sources>
          <h3 className={s.drawerSub}>언어별로 나오는 값</h3>
          <div className={s.scroll}><table className={s.table}><thead><tr><th scope="col">항목</th><th scope="col">영어 화면</th><th scope="col">일본어 화면</th></tr></thead>
            <tbody>{languageSources(previewValid).map((row) => <tr key={row.key} data-language-source={row.key}><th scope="row">{names([row.key])}</th>{(['en', 'ja'] as const).map((code) => <td key={code} data-from={row[code] ?? 'none'}>{sourceText(code, row[code])}</td>)}</tr>)}</tbody></table></div>
          <p className={s.meta}>비어 있으면 영어 화면은 한국어를, 일본어 화면은 영어와 한국어 차례로 씁니다. 자동으로 번역하거나 저장하지 않습니다.</p>
        </div>
      </section>
    </div>
    {announced && <form action={savePending} className={s.card} data-pending-form>
      <h2 className={s.sectionTitle}>비어 있을 때 “(준비중)”으로 알리기</h2>
      <p className={s.meta}>고른 항목은 비어 있으면 고객 화면에 “(준비중)”(영어는 “(Coming soon)”, 일본어는 “（準備中）”)으로 나옵니다. 고르지 않은 항목은 비어 있으면 나오지 않습니다. 이렇게 알려도 판매 준비에서는 입력하지 않은 항목으로 셉니다.</p>
      <div className={s.stack}>{pendingKeys.map((key) => <label key={key} className={s.agree}><input type="checkbox" name={key} defaultChecked={announced.includes(key)} disabled={!savePending} /> {pendingLabel[key]}</label>)}</div>
      <PendingButton size="sm" variant="default" disabled={!savePending} pendingLabel="저장 중…">표시 방법 저장</PendingButton></form>}
    {result.history && result.history.length > 0 && <details data-seller-history><summary>변경 이력 {result.history.length}건</summary>
      <div className={s.diffList}>{result.history.map((row) => <section key={row.revision} className={s.card}><h3>{exactKst(row.saved_at)}</h3>
        <SellerDiff changed={row.changed} before={row.before} after={row.after} />
        <Button type="button" size="compact-sm" variant="default" disabled={disabled} onClick={() => { setReviewing(false); setDraft((current) => ({ ...current, ...Object.fromEntries(row.changed.map((key) => [key, row.before[key] ?? ''])) })); }}>바꾸기 전 값을 입력칸에 넣기</Button></section>)}
      <p className={s.meta}>넣은 값은 위 입력칸에만 들어갑니다. ‘변경 내용 확인’을 거쳐 저장해야 공개됩니다.</p></div></details>}
    <p className={s.footnote}>
        {revision === 0 ? '아직 저장한 적이 없습니다 · ' : savedAt ? `마지막 저장 ${exactKst(savedAt)} · ` : '저장됨 (시각은 새로 고침하면 표시됩니다) · '}
      저장 기록은 감사 기록에 남지만, 감사 기록에는 바뀐 항목 이름만 저장하고 입력한 값은 저장하지 않습니다.
      다른 화면에서 먼저 저장했다면 덮어쓰지 않고 새로 고침을 안내합니다.
    </p>
  </div>;
}

const sourceText = (page: 'en' | 'ja', from: 'ko' | 'en' | 'ja' | null) => from === null ? '나오지 않음' : from === page ? '입력한 값' : `${from === 'ko' ? '한국어' : '영어'}로 대신`;

/** Field by field, what was there and what replaces it. */
function SellerDiff({ changed, before, after }: { changed: readonly SellerKey[]; before: Partial<SellerValues>; after: Partial<SellerValues> }) {
  const shown = (value: string | null | undefined) => value ?? <span className={s.meta}>비어 있음</span>;
  return <div className={s.scroll}><table className={s.table}>
    <thead><tr><th scope="col">항목</th><th scope="col">바꾸기 전</th><th scope="col">바꾼 뒤</th></tr></thead>
    <tbody>{changed.map((key) => <tr key={key}><th scope="row">{sellerFields[key].label.replace(' (선택)', '')}</th><td>{shown(before[key])}</td><td>{shown(after[key])}</td></tr>)}</tbody>
  </table></div>;
}
