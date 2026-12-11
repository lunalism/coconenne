import { NativeSelect, TextInput } from '@mantine/core';
import { PendingButton } from '@/components/pending-button';
import { Pill } from '@/components/studio-views';
import { shortKst } from '@/lib/admin/list';
import type { CategoryKind, CategoryRow } from '@/lib/admin/products';
import { urlExample } from '@/lib/commerce/readiness';
import s from '@/app/site.module.css';

type Action = (form: FormData) => Promise<void>;
export type CategoryActions = {
  save: (id: string | null) => Action;
  setStatus: (id: string, status: 'active' | 'archived') => Action;
  remove: (id: string) => Action;
};

export const kindName: Record<CategoryKind, string> = { workbook: '교재', diary: '다이어리 (선택 정보: 기간·날짜·연도·색상)', font: '폰트 (아직 판매 불가)' };
const kindOptions = (Object.keys(kindName) as CategoryKind[]).map((value) => ({ value, label: kindName[value] }));
const starting = ['handwriting', 'diary', 'font'];
const disabledNote = '검토용 합성 화면에서는 실행되지 않습니다.';

/** Unused: never numbered and no product. Only then can the code or kind change, or the category be deleted. */
const unused = (row: CategoryRow) => row.next_number <= 1 && row.product_count === 0 && !starting.includes(row.code);

/**
 * Studio → 설정 → 상품 분류 (DEC-053). Renders what it is given and authorizes nothing: the /studio page
 * passes public.studio_categories() after requireAdmin(), and every action re-checks full Studio
 * authorization in SQL, where the code lock, the sequence and archive-instead-of-delete are enforced.
 */
export function CategoriesView({ result, actions, saved }: {
  result: { ok: true; rows: CategoryRow[] } | { ok: false; code: string }; actions?: CategoryActions; saved?: string;
}) {
  if (!result.ok) return <div className={s.studioBody}><p className={s.note} role="alert">상품 분류를 불러오지 못했습니다 ({result.code}).</p></div>;
  const disabled = !actions;
  return <div className={s.studioBody}>
    {saved && <p className={s.note} role="status">{saved}</p>}
    <p className={s.meta}>새 상품의 주소는 <code>/products/분류코드-번호</code>로 저장할 때 정해집니다. 번호는 분류마다 1부터 늘어나며 다시 쓰지 않습니다. 한 번 쓰인 분류의 코드는 바꿀 수 없고, 상품의 분류를 바꿔도 이미 정해진 주소는 그대로입니다.</p>
    <section aria-labelledby="category-list" className={s.studioSection}>
      <h2 id="category-list" className={s.sectionTitle}>분류</h2>
      <ul className={s.accountList}>{result.rows.map((row) => {
        const locked = !unused(row);
        return <li key={row.id} className={s.accountItem}>
          <div className={s.accountHead}>
            <strong>{row.name}</strong><code>{row.code}</code>
            <Pill tone={row.status === 'active' ? 'ok' : 'info'}>{row.status === 'active' ? '사용 중' : '보관'}</Pill>
            <span className={s.meta}>{kindName[row.kind]} · 상품 {row.product_count}개 · 다음 번호 {urlExample(row.code).replace('000001', String(row.next_number).padStart(6, '0'))}{row.archived_at ? ` · 보관 ${shortKst(row.archived_at)}` : ''}</span>
          </div>
          <div className={s.accountActions}>
            {row.status === 'active'
              ? <form action={actions?.setStatus(row.id, 'archived')}><PendingButton variant="default" size="xs" disabled={disabled}>보관</PendingButton></form>
              : <form action={actions?.setStatus(row.id, 'active')}><PendingButton variant="default" size="xs" disabled={disabled}>다시 사용</PendingButton></form>}
            {!locked && <form action={actions?.remove(row.id)}><PendingButton variant="default" size="xs" disabled={disabled}>삭제</PendingButton></form>}
          </div>
          <details><summary>정보 수정</summary>
            <form action={actions?.save(row.id)} className={s.stack}>
              <div className={s.accountFields}>
                <TextInput name="name" label="이름" required maxLength={40} defaultValue={row.name} disabled={disabled} />
                <TextInput name="code" label="코드" required maxLength={20} defaultValue={row.code} disabled={disabled} readOnly={locked}
                  description={locked ? '주소에 쓰였거나 기본 분류라 바꿀 수 없음' : '영문 소문자로 시작, 영문 소문자·숫자 2~20자'} />
                <NativeSelect name="kind" label="종류" data={kindOptions} defaultValue={row.kind} disabled={disabled || locked}
                  description={locked ? '쓰인 분류의 종류는 바꿀 수 없음' : undefined} />
                {locked && <input type="hidden" name="kind" value={row.kind} />}
              </div>
              <div><PendingButton variant="default" size="xs" disabled={disabled}>저장</PendingButton></div>
            </form>
          </details>
        </li>;
      })}</ul>
      {disabled && <p className={s.meta}>{disabledNote}</p>}
    </section>
    <section aria-labelledby="category-add" className={s.studioSection}>
      <h2 id="category-add" className={s.sectionTitle}>분류 추가 <span className={s.scope}>코드는 새 상품 주소의 앞부분이 됩니다</span></h2>
      <form action={actions?.save(null)} className={s.stack}>
        <div className={s.accountFields}>
          <TextInput name="name" label="이름" required maxLength={40} disabled={disabled} />
          <TextInput name="code" label="코드" required maxLength={20} pattern="[a-z][a-z0-9]{1,19}" disabled={disabled} autoComplete="off"
            description="예: sticker → /products/sticker-000001" />
          <NativeSelect name="kind" label="종류" data={kindOptions} defaultValue="workbook" disabled={disabled} />
        </div>
        <div><PendingButton size="xs" disabled={disabled}>분류 추가</PendingButton></div>
      </form>
    </section>
  </div>;
}
