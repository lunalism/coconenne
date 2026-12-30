import Link from 'next/link';
import { Checkbox, TextInput } from '@mantine/core';
import { ActionLink } from '@/components/action-link';
import { PendingButton } from '@/components/pending-button';
import { StoreCheckForm } from '@/components/studio-app-check';
import { appKinds, appSlots, infoChanges, infoFields, kindName, platforms, type AppRow, type StudioApp } from '@/lib/admin/apps';
import { exactKst } from '@/lib/admin/list';
import { policyStatus, policyStatusLabel, policyStatusTone, seoulToday } from '@/lib/admin/policies';
import { appPath, type AppInfo } from '@/lib/apps/types';
import { localePath } from '@/lib/i18n/config';
import { policyLanguage, policyLocales } from '@/lib/policies/types';
import s from '@/app/site.module.css';
import e from '@/app/policy-editor.module.css';

type Action = (form: FormData) => Promise<void>;
const messages: Record<string, string> = {
  info: '저장했습니다. 다시 배포하지 않아도 방문자 화면에 바로 반영됩니다.', imported: '사이트에 들어 있던 글을 초안으로 가져왔습니다. 공개한 것은 아닙니다.', together: '고른 문서를 세 언어로 함께 공개했습니다.',
  shown: '방문자가 이 앱의 안내를 볼 수 있습니다. 로그인하지 않은 창에서 9개 주소를 확인해 주세요.', hidden: '방문자에게 이 앱의 안내를 숨겼습니다. 글과 기록은 그대로 있습니다.', published: '공개했습니다.', scheduled: '공개를 예약했습니다. 시각이 되면 저절로 공개됩니다.',
};
const pill = (row: AppRow, now: Date) => { const status = policyStatus(row, now); return <span className={s.pill} data-tone={row.origin_url ? 'muted' : policyStatusTone[status]}>{row.origin_url ? '이전 주소의 시행본' : policyStatusLabel[status]}</span>; };

export function AppList({ apps, code, base, waiting, create, bring }: { apps: StudioApp[] | null; code?: string; base: string; /** Apps in the site's code that Studio does not have yet. */ waiting: { slug: string; name: string }[]; create: Action; bring: (slug: string) => Promise<void> }) {
  if (!apps) return <div className={s.studioBody}><p className={s.loadError} role="alert">앱을 불러오지 못했습니다 (오류 코드 <code>{code ?? 'unknown'}</code>). 마이그레이션 35가 적용되었는지 확인해 주세요. 방문자 화면은 바뀌지 않습니다.</p></div>;
  return <div className={s.studioBody} data-apps={apps.length}>
    <p className={s.meta}>앱마다 지원 안내, 개인정보처리방침, 이용약관을 따로 관리합니다. 홈페이지의 정책 12종과 섞이지 않으며, 공개하기 전에는 방문자에게 보이지 않습니다.</p>
    {apps.map((app) => { const slots = appSlots(app.documents); return <section key={app.slug} className={s.card} data-app={app.slug}>
      <p><strong>{app.info.name}</strong> <span className={s.pill} data-tone={app.shown ? 'ok' : 'muted'}>{app.shown ? '방문자에게 보임' : '숨김'}</span></p>
      <p className={s.meta}>버전 {app.info.version} · 시행 중인 문서 {slots.filter(({ live }) => live).length} / 9 · 작성 중 {slots.filter(({ open }) => open).length}</p><ActionLink size="xs" href={`${base}/apps/${app.slug}`}>관리</ActionLink></section>; })}
    {waiting.map(({ slug, name }) => <form key={slug} action={bring.bind(null, slug)} className={s.card}><p><strong>{name}</strong> <span className={s.meta}>사이트에 글이 준비되어 있습니다. 초안으로 가져와 확인한 뒤 공개할 수 있습니다.</span></p>
      <PendingButton size="sm" pendingLabel="가져오는 중…">{name} 초안 가져오기</PendingButton></form>)}
    <details className={s.card} data-new-app><summary>새 앱 추가</summary>
      <p className={s.meta}>새 앱은 숨긴 상태로 시작합니다. 9개 문서가 모두 시행 중이어야 방문자에게 열 수 있습니다. 앱 소개 화면은 별도로 만들어야 합니다.</p>
      <InfoForm action={create} info={null} /></details>
  </div>;
}

function InfoForm({ info, action }: { info: AppInfo | null; action: Action }) {
  return <form action={action} className={s.stack} data-app-info>
    {!info && <TextInput name="slug" label="주소에 쓸 영문 이름" description="소문자, 숫자, - 만. 나중에 바꿀 수 없습니다. 예: coconenne.net/apps/my-app/support" required pattern="[a-z][a-z0-9\-]{0,39}" maxLength={40} autoCapitalize="none" autoCorrect="off" />}
    {infoFields.map(({ key, label, hint }) => key === 'platform' ? <label key={key}>{label}<br /><select name={key} defaultValue={info?.platform ?? 'iPhone'} style={{ font: 'inherit', fontSize: 16, padding: 8 }}>{platforms.map((item) => <option key={item}>{item}</option>)}</select></label>
      : <TextInput key={key} name={key} label={label} description={hint || undefined} type={key === 'released_on' ? 'date' : key === 'email' ? 'email' : 'text'} defaultValue={info?.[key] ?? ''} required={['name', 'version', 'min_os', 'email'].includes(key)} maxLength={key === 'name' ? 60 : 254} autoComplete="off" />)}
    <fieldset className={s.stack}><legend>앱이 지원하는 언어</legend>{policyLocales.map((locale) => <Checkbox key={locale} name="languages" value={locale} label={policyLanguage[locale]} defaultChecked={info ? info.languages.includes(locale) : true} />)}</fieldset>
    <div><PendingButton pendingLabel="저장하는 중…">{info ? '기본 정보 저장' : '숨긴 상태로 만들기'}</PendingButton></div></form>;
}

export function AppView({ app, base, now, saved, problems, actions }: { app: StudioApp; base: string; now: Date; saved?: string; /** By document id. */ problems: Record<string, string[]>;
  actions: { save: Action; start: Action; together: Action; show: Action } }) {
  const slots = appSlots(app.documents, now), page = `${base}/apps/${app.slug}`, today = seoulToday(now), complete = slots.every(({ live }) => live);
  const ready = appKinds.filter((kind) => slots.filter((slot) => slot.kind === kind).every(({ open }) => open && open.state !== 'scheduled'));
  const start = (kind: string, locale: string, from: string, label: string) => <form action={actions.start}><input type="hidden" name="app" value={app.slug} /><input type="hidden" name="kind" value={kind} /><input type="hidden" name="locale" value={locale} /><input type="hidden" name="from" value={from} /><PendingButton size="xs" variant="default" pendingLabel="만드는 중…">{label}</PendingButton></form>;
  return <div className={s.studioBody} data-app={app.slug} data-shown={app.shown}>
    {saved && messages[saved] && <p className={s.note} role="status">{messages[saved]}</p>}
    <nav aria-label="이 화면의 목차"><p className={s.meta}><a href="#info">기본 정보</a> · <a href="#support">고객지원</a> · <a href="#privacy">개인정보처리방침</a> · <a href="#terms">이용약관</a> · <a href="#together">함께 공개</a> · <a href="#open">공개 여부</a> · <a href="#changes">변경 이력</a></p></nav>
    <section id="info" className={s.studioSection}><h2 className={s.sectionTitle}>기본 정보와 다운로드 링크</h2>
      <p className={s.meta}>버전, 최소 OS, 이메일, 다운로드 링크는 문서를 새로 만들지 않아도 9개 화면에 함께 반영됩니다.{app.slug === 'mellow' && ' 소개 화면에서는 버전 줄이 함께 바뀝니다.'}</p>
      <details className={s.card}><summary>{app.info.name} {app.info.version} · iOS {app.info.min_os} 이상 · {app.info.email}</summary><InfoForm key={app.revision} info={app.info} action={actions.save} /></details>
      <StoreCheckForm app={app.slug} />
    </section>
    {appKinds.map((kind) => <section key={kind} id={kind} className={s.studioSection} data-app-kind={kind}>
      <h2 className={s.sectionTitle}>{kindName[kind]} <Link className={s.meta} href={`${page}/compare/${kind}`}>한국어·영어 비교</Link> <Link className={s.meta} href={`${page}/compare/${kind}?with=ja`}>한국어·일본어 비교</Link></h2>
      <div className={e.pair}>{slots.filter((slot) => slot.kind === kind).map((slot) => <div key={slot.locale} className={s.card} data-app-slot={`${kind}-${slot.locale}`} data-status={slot.status}>
        <p><strong>{policyLanguage[slot.locale]}</strong> <span className={s.pill} data-tone={policyStatusTone[slot.status]}>{policyStatusLabel[slot.status]}</span>{slot.live && slot.open && <> {pill(slot.open, now)}</>}</p>
        {slot.live && <p className={s.meta}>버전 {slot.live.version} · {slot.live.effective_on} 시행</p>}{slot.waiting && <p className={s.meta}>버전 {slot.waiting.version} · {slot.waiting.effective_on}부터 시행</p>}
        {slot.origin && <p className={s.meta}>최초 시행일 {slot.origin.effective_on} (이전 주소)</p>}
        {slot.open?.state === 'scheduled' && slot.open.publish_at && <p className={s.meta}>{exactKst(slot.open.publish_at)} 공개 예정</p>}
        {slot.outdated && <p className={s.meta} data-outdated><b>번역 검토 필요</b> · 한국어 최신 글과 대조해 주세요.</p>}
        {slot.open && (problems[slot.open.id] ?? []).map((line) => <p key={line} className={s.missingValue}>{line}</p>)}
        <div className={e.buttons}>{slot.open ? <ActionLink size="xs" href={`${page}/${slot.open.id}`}>{slot.open.state === 'scheduled' ? '예약 확인' : '이어서 쓰기'}</ActionLink>
          : start(kind, slot.locale, (slot.waiting ?? slot.live)?.id ?? 'blank', slot.waiting ?? slot.live ? '새 버전 만들기' : '빈 글로 시작')}
          {app.shown && slot.live && <a className={s.meta} href={localePath(slot.locale, appPath(app.slug, kind))} target="_blank" rel="noopener">공개 화면 열기</a>}</div>
        {slot.rows.length > 0 && <details><summary className={s.meta}>버전 {slot.rows.length}개</summary><ul className={s.plainList}>{slot.rows.map((row) => <li key={row.id}><Link href={`${page}/${row.id}`}>{row.version ? `버전 ${row.version}` : `${exactKst(row.created_at)} 작성`}</Link> {pill(row, now)}
          <span className={s.meta}> {[row.effective_on && `${row.effective_on} 시행`, row.change_note, row.updated_name].filter(Boolean).join(' · ')}</span></li>)}</ul></details>}
      </div>)}</div></section>)}
    <section id="together" className={s.studioSection}><h2 className={s.sectionTitle}>세 언어 함께 공개</h2>
      {ready.length === 0 ? <p className={s.meta}>한국어, 영어, 일본어 초안이 모두 있는 문서가 여기에 나옵니다. 문서 하나씩 예약하거나 공개하려면 그 문서를 여세요.</p> : <form action={actions.together} className={s.stack} data-app-together>
        <p className={s.meta}>고른 문서를 한 번에 공개합니다. 하나라도 거절되면 아무것도 바뀌지 않습니다. 이 화면을 연 뒤 글이 바뀌었어도 공개하지 않습니다.</p>
        {ready.map((kind) => { const open = slots.filter((slot) => slot.kind === kind).map((slot) => slot.open!), bad = open.some((row) => problems[row.id]?.length); return <div key={kind}>
          <Checkbox name="kind" value={kind} disabled={bad} label={`${kindName[kind]} (3개 언어)${bad ? ' · 확인할 것이 남아 있습니다' : ''}`} />{open.map((row) => <input key={row.id} type="hidden" name={`text-${kind}`} value={`${row.id}:${row.sha256}`} />)}</div>; })}
        <TextInput type="date" name="effective_on" label="공통 시행일 (한국 시간)" defaultValue={today} min={today} required maw={260} />
        <Checkbox name="confirmed" required label="읽고 확인했습니다. 공개한 버전은 고치거나 지울 수 없고, 새 버전으로만 바꿉니다." />
        <div><PendingButton pendingLabel="공개하는 중…">고른 문서 함께 공개</PendingButton></div></form>}
    </section>
    <section id="open" className={s.studioSection}><h2 className={s.sectionTitle}>방문자에게 공개</h2>
      <form action={actions.show} className={s.card} data-app-show><p><strong>{app.shown ? '방문자가 볼 수 있습니다.' : '지금은 숨겨져 있습니다.'}</strong></p>
        <p className={s.meta}>{app.shown ? '숨기면 9개 주소가 모두 ‘찾을 수 없음’이 됩니다. App Store와 앱이 이 주소를 쓰고 있다면 숨기지 마세요.' : complete ? '9개 문서가 모두 시행 중입니다.' : '9개 문서가 모두 시행 중이어야 열 수 있습니다.'}</p>
        <Checkbox name="confirmed" required label={app.shown ? '링크가 끊길 수 있다는 것을 확인했습니다.' : '9개 문서를 읽고 확인했습니다.'} /><p />
        <PendingButton variant={app.shown ? 'default' : 'filled'} disabled={!app.shown && !complete}>{app.shown ? '방문자에게 숨기기' : '방문자에게 공개'}</PendingButton></form></section>
    <section id="changes" className={s.studioSection}><h2 className={s.sectionTitle}>기본 정보 변경 이력</h2>
      <ul className={s.plainList} data-app-changes>{app.changes.map((row) => <li key={row.revision}><strong>{exactKst(row.changed_at)}</strong> <span className={s.meta}>{row.name ?? '운영자'}</span><br />
        {row.before ? infoChanges(row.before, row.after).map((change) => `${change.label}: ${change.before || '(없음)'} → ${change.after || '(없음)'}`).join(' · ') : '처음 저장'}</li>)}</ul></section>
  </div>;
}
