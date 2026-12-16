'use client';

import { Button, Group, Switch } from '@mantine/core';
import { useActionState, useEffect, useRef, useState } from 'react';
import { PendingButton } from '@/components/pending-button';
import {
  changedAtKst, changedByLabel, languageErrorText, type LanguageChangeState, type LanguageRow, type LanguagesResult,
} from '@/lib/admin/languages';
import { localePath } from '@/lib/i18n/config';
import s from '@/app/site.module.css';

type ChangeAction = (previous: LanguageChangeState, form: FormData) => Promise<LanguageChangeState>;

/**
 * Studio → 설정 → 언어 관리 (DEC-086). One row per storefront language: native name, publication status, last change
 * (Asia/Seoul) and the operator who made it, a preview link and the publication switch. The switch never changes
 * anything by itself: it opens a confirmation that states the effect, and only its confirm button sends the change
 * (with the revision shown, so a change made elsewhere meanwhile is refused). Korean is the default language: always
 * public, its switch disabled. Without `action` (the local /demo copy) every control is disabled.
 */
export function LanguagesView({ result, action }: { result: LanguagesResult; action?: ChangeAction }) {
  const [state, formAction] = useActionState<LanguageChangeState, FormData>(async (previous, form) =>
    action ? action(previous, form) : previous, { status: 'idle' });
  const [confirming, setConfirming] = useState<LanguageRow | null>(null);
  const status = useRef<HTMLParagraphElement>(null);
  // After a change the page re-renders with fresh rows; close the confirmation and move focus to the outcome.
  useEffect(() => {
    if (state.status === 'idle') return;
    setConfirming(null);
    status.current?.focus();
  }, [state]);

  if (!result.ok) {
    return <p className={s.note} role="alert" data-languages-error>
      {languageErrorText(result.code)} 공개 상태를 읽지 못하는 동안 사이트는 한국어만 공개합니다.
    </p>;
  }
  const publicNames = result.rows.filter((row) => row.published).map((row) => row.nativeName);
  return <div className={s.stack} data-languages>
    <p className={s.meta}>
      지금 공개된 언어: <strong data-public-languages>{publicNames.join(' · ')}</strong>
      {publicNames.length === 1 ? ' (한국어만 공개되어 사이트 헤더에 언어 선택이 보이지 않습니다)' : ' (사이트 헤더에 공개된 언어만 보입니다)'}
    </p>
    {state.status !== 'idle' && <p ref={status} tabIndex={-1} className={state.status === 'error' ? s.note : s.meta}
      role={state.status === 'error' ? 'alert' : 'status'} data-language-outcome={state.status}>
      {state.status === 'error' ? languageErrorText(state.code)
        : state.status === 'unchanged' ? '이미 같은 상태라 바뀐 것이 없습니다.'
          : `${result.rows.find((row) => row.locale === state.locale)?.nativeName ?? state.locale}을(를) ${state.published ? '공개했습니다. 지금부터 모든 방문자에게 보입니다' : '비공개로 바꿨습니다. 지금부터 방문자에게 보이지 않습니다'}. 감사 기록에 남았습니다.`}
    </p>}
    <div className={s.scroll}>
      <table className={`${s.table} ${s.stackTable}`} data-language-table>
        <thead><tr><th scope="col">언어</th><th scope="col">공개 상태</th><th scope="col">마지막 변경 (KST)</th><th scope="col">변경한 운영자</th><th scope="col">미리보기</th><th scope="col">공개 설정</th></tr></thead>
        <tbody>
          {result.rows.map((row) => <tr key={row.locale} data-language-row={row.locale} aria-current={confirming?.locale === row.locale ? 'true' : undefined}>
            <th scope="row"><span lang={row.locale}>{row.nativeName}</span> <span className={s.meta}>({row.locale})</span></th>
            <td data-label="공개 상태">{row.isDefault ? <span className={s.pill} data-tone="ok">기본 언어 · 항상 공개</span>
              : row.published ? <span className={s.pill} data-tone="ok" data-state="public">공개</span>
                : <span className={s.pill} data-tone="muted" data-state="private">비공개</span>}</td>
            <td data-label="마지막 변경">{row.updatedAt ? <time dateTime={row.updatedAt}>{changedAtKst(row.updatedAt)}</time> : <span className={s.meta}>변경 기록 없음</span>}</td>
            <td data-label="변경한 운영자" className={s.wrapCell}>{changedByLabel(row.updatedBy)}</td>
            <td data-label="미리보기">
              {/* Opens the storefront in this language. For an unpublished language only this operator session sees it
                  (decided on the server from the verified MFA session); everyone else gets 404. */}
              <a href={localePath(row.locale, '/')} target="_blank" rel="noopener" data-language-preview={row.locale}>
                {row.published ? '사이트 보기' : '미리보기 (운영자만)'} <span aria-hidden="true">↗</span><span className={s.visuallyHidden}> (새 창)</span>
              </a>
            </td>
            <td data-label="공개 설정">
              <Switch checked={row.published} disabled={row.isDefault || !action || confirming !== null}
                label={row.isDefault ? '항상 공개' : row.published ? '공개 중' : '비공개'}
                aria-label={`${row.nativeName} 공개`} data-language-switch={row.locale}
                onChange={() => setConfirming(row)} />
            </td>
          </tr>)}
        </tbody>
      </table>
    </div>
    {confirming && <Confirm row={confirming} formAction={formAction} onCancel={() => setConfirming(null)} />}
    <section aria-labelledby="languages-rules" className={s.stack}>
      <h2 id="languages-rules" className={s.drawerSub}>공개 설정이 바꾸는 것과 바꾸지 않는 것</h2>
      <ul className={s.meta}>
        <li>바꾸는 것: 그 언어의 사이트 주소(예: /en, /ja와 그 아래 모든 페이지)를 모든 방문자에게 열거나 닫고, 사이트 헤더의 언어 선택에 넣거나 뺍니다. 저장 즉시 적용되며 다시 배포할 필요가 없습니다.</li>
        <li>바꾸지 않는 것: 상품 공개, 가격, 통화, 주문, 결제, 내 서재, 다운로드, 구매·다운로드 안내와 동의 기록. 언어를 닫아도 이미 구매한 상품과 주문은 그대로입니다.</li>
        <li>비공개 언어의 미리보기는 2단계 인증을 마친 운영자에게만, 서버가 세션을 확인한 뒤 보여 주며 캐시에 남기지 않습니다.</li>
        <li>검색 노출(noindex)은 이 설정과 별개로 그대로입니다.</li>
        <li>모든 변경은 감사 기록에 남습니다(언어 공개 / 언어 비공개 전환).</li>
      </ul>
    </section>
  </div>;
}

function Confirm({ row, formAction, onCancel }: { row: LanguageRow; formAction: (form: FormData) => void; onCancel: () => void }) {
  const next = !row.published;
  const path = localePath(row.locale, '/');
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return <form action={formAction} className={s.noticeConfirm} role="alertdialog" aria-labelledby="language-confirm-title"
    aria-describedby="language-confirm-effect" data-language-confirm={row.locale}
    onKeyDown={(event) => { if (event.key === 'Escape') onCancel(); }}>
    <h3 id="language-confirm-title" ref={heading} tabIndex={-1} className={s.drawerSub}>
      <span lang={row.locale}>{row.nativeName}</span>을(를) {next ? '공개할까요?' : '비공개로 바꿀까요?'}
    </h3>
    <div id="language-confirm-effect">
      {next ? <p>저장하는 즉시 <code>{path}</code>와 그 아래 모든 페이지가 <strong>모든 방문자에게 공개</strong>되고, 사이트 헤더의 언어 선택에 {row.nativeName}이(가) 나타납니다.</p>
        : <p>저장하는 즉시 <code>{path}</code>와 그 아래 모든 페이지가 <strong>방문자에게 “찾을 수 없음”</strong>으로 바뀌고 사이트 헤더의 언어 선택에서 빠집니다. 2단계 인증을 마친 운영자는 계속 미리볼 수 있습니다.</p>}
      <p>상품 공개, 가격, 주문, 내 서재, 다운로드, 구매 안내와 동의 기록은 바뀌지 않습니다. 이 변경은 감사 기록에 남습니다.</p>
    </div>
    <input type="hidden" name="locale" value={row.locale} />
    <input type="hidden" name="published" value={String(next)} />
    <input type="hidden" name="revision" value={row.revision} />
    <input type="hidden" name="confirm" value={row.locale} />
    <Group gap="sm">
      <PendingButton color={next ? undefined : 'red'} pendingLabel="저장 중…">{next ? '공개로 전환' : '비공개로 전환'}</PendingButton>
      <Button type="button" variant="default" onClick={onCancel}>취소</Button>
    </Group>
  </form>;
}
