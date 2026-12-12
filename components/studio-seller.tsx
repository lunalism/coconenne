'use client';

import { TextInput } from '@mantine/core';
import { useActionState, useEffect, useState } from 'react';
import { PendingButton } from '@/components/pending-button';
import { SellerDetails, SellerFooterLines, SupportContact } from '@/components/seller-info';
import { exactKst } from '@/lib/admin/list';
import { errorMessage } from '@/lib/commerce/errors';
import {
  changedSeller, hasAnySeller, missingSeller, parseSeller, sellerFieldError, sellerFields, sellerKeys,
  type SellerKey, type SellerSaveState, type SellerValues,
} from '@/lib/commerce/seller';
import s from '@/app/site.module.css';

export type SellerSettingsResult = { ok: true; values: SellerValues; revision: number; updated_at: string | null } | { ok: false; code: string };
type SaveAction = (state: SellerSaveState, form: FormData) => Promise<SellerSaveState>;

const asDraft = (values: SellerValues) => Object.fromEntries(sellerKeys.map((key) => [key, values[key] ?? ''])) as Record<SellerKey, string>;
const names = (keys: readonly SellerKey[]) => keys.map((key) => sellerFields[key].label.replace(' (선택)', '')).join(', ');

// Width per field: names and the address full width, numbers short, the rest in between.
const size: Record<SellerKey, string> = {
  business_name: s.sellerFull, representative: s.sellerFull, business_number: s.sellerShort, mail_order_number: s.sellerShort,
  registration_authority: s.sellerShort, address: s.sellerFull, support_phone: s.sellerShort, support_email: s.sellerLong,
  support_hours: s.sellerFull, confirmation_timing: s.sellerFull,
};
const groups: { title: string; keys: SellerKey[] }[] = [
  { title: '사업자 정보', keys: ['business_name', 'representative', 'business_number', 'mail_order_number', 'registration_authority', 'address'] },
  { title: '고객 지원', keys: ['support_phone', 'support_email', 'support_hours', 'confirmation_timing'] },
];

/**
 * Studio → 설정 → 판매자·고객지원. Renders what it is given and authorizes nothing: the /studio page passes
 * public.studio_seller_settings() after requireAdmin(), and the save action re-checks full Studio
 * authorization in the server action and in SQL. The preview shows the draft exactly as customers would
 * see it, but nothing typed here is public until “공개 정보 저장” succeeds. The local review copy passes
 * synthetic values and no action (everything disabled).
 */
export function SellerSettingsView({ result, action }: { result: SellerSettingsResult; action?: SaveAction }) {
  const [state, formAction, pending] = useActionState<SellerSaveState, FormData>(action ?? (async (current) => current), { status: 'idle' });
  const initial = result.ok ? result.values : null;
  const [saved, setSaved] = useState<SellerValues | null>(initial);
  const [revision, setRevision] = useState(result.ok ? result.revision : 0);
  const [draft, setDraft] = useState<Record<SellerKey, string>>(() => asDraft(initial ?? parseSeller({}).values));
  const [savedAt, setSavedAt] = useState(result.ok ? result.updated_at : null);
  const [touched, setTouched] = useState<Partial<Record<SellerKey, boolean>>>({});

  useEffect(() => {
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
  const missing = missingSeller(saved);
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
    {missing.length > 0
      ? <p className={s.meta} data-missing>아직 입력하지 않은 필수 공개 항목: <span className={s.missingValue}>{names(missing)}</span></p>
      : <p className={s.meta}>필수 공개 항목을 모두 입력했습니다.</p>}
    <div className={s.sellerLayout}>
      <form action={formAction} className={s.stack} aria-busy={pending || undefined} noValidate>
        <input type="hidden" name="revision" value={revision} />
        {groups.map((group) => <fieldset key={group.title} className={s.sellerGroup} disabled={disabled}>
          <legend className={s.sectionTitle}>{group.title}</legend>
          <div className={s.sellerGrid}>
            {group.keys.map((key) => <TextInput key={key} className={size[key]} name={key} value={draft[key]}
              label={<>{sellerFields[key].label} <span className={s.publicTag}>공개</span></>}
              description={sellerFields[key].example ? `${sellerFields[key].hint} · 예 ${sellerFields[key].example}` : sellerFields[key].hint}
              error={fieldError(key)} maxLength={sellerFields[key].max + 20} autoComplete="off" spellCheck={false}
              inputMode={key === 'business_number' || key === 'support_phone' ? 'tel' : key === 'support_email' ? 'email' : undefined}
              onChange={(event) => { const value = event.currentTarget.value; setDraft((current) => ({ ...current, [key]: value })); }}
              onBlur={() => setTouched((current) => ({ ...current, [key]: true }))} />)}
          </div>
        </fieldset>)}
        <div className={s.sellerActions}>
          <PendingButton disabled={disabled} pendingLabel="저장 중…">공개 정보 저장</PendingButton>
          <span className={s.meta} role="status" aria-live="polite">
            {pendingChanges.length > 0 ? `저장하지 않은 변경 ${pendingChanges.length}개 · 아직 고객에게 보이지 않습니다` : '저장된 내용과 같습니다'}
          </span>
        </div>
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
          <SellerFooterLines values={previewValid} />
        </div>
      </section>
    </div>
    <p className={s.footnote}>
        {revision === 0 ? '아직 저장한 적이 없습니다 · ' : savedAt ? `마지막 저장 ${exactKst(savedAt)} · ` : '저장됨 (시각은 새로 고침하면 표시됩니다) · '}
      저장 기록은 감사 기록에 남지만, 감사 기록에는 바뀐 항목 이름만 저장하고 입력한 값은 저장하지 않습니다.
      다른 화면에서 먼저 저장했다면 덮어쓰지 않고 새로 고침을 안내합니다.
    </p>
  </div>;
}
