// The log of Studio (변경 기록): names, kinds of work, results and what of an entry is shown. Pure module with relative imports for node --test.
import { studioAppPath, studioAssistantPath, studioCatalogPath, studioGoodsPath, studioLanguagesPath, studioLegalPath, studioPath, studioPoliciesPath, studioPolicyPath, studioProjectPath, studioReadinessPath, studioRegisterOpen, studioSearchPath, studioSecurityPath, studioSellerPath, studioSitePath, studioTextPath } from './paths.ts';

const labels: Record<string, string> = {
  order_created: '주문 생성',
  payment_confirmed: '입금 확인',
  product_status: '상품 상태 변경',
  product_created: '상품 등록',
  product_updated: '상품 정보 변경',
  product_price: '상품 가격 변경',
  product_language: '교재 언어 변경',
  product_price_bulk: '월간 교재 가격 일괄 설정',
  product_cover: '상품 표지 등록',
  product_asset: '교재 파일 버전 등록',
  import_batch_open: '일괄 등록 작업 시작',
  import_batch_close: '일괄 등록 작업 마침',
  product_series: '상품 시리즈 지정',
  series_prices: '시리즈 가격 설정',
  product_category_created: '상품 분류 추가',
  product_category_updated: '상품 분류 변경',
  product_category_status: '상품 분류 사용 상태 변경',
  product_category_deleted: '상품 분류 삭제',
  transfer_reported: '고객 입금 알림',
  operator_notification_accepted: '운영자 텔레그램 알림 전송됨',
  operator_notification_failed: '운영자 텔레그램 알림 실패',
  operator_notification_requeued: '운영자 텔레그램 알림 재시도',
  payment_account_created: '입금 계좌 추가',
  payment_account_updated: '입금 계좌 정보 변경',
  payment_account_status: '입금 계좌 상태 변경',
  payment_account_reordered: '입금 계좌 순서 변경',
  payment_account_deleted: '입금 계좌 삭제',
  seller_settings_updated: '판매자·고객지원 정보 변경',
  seller_filing_updated: '통신판매업 신고 진행 상태 변경',
  pending_display_updated: '준비 중 표시 항목 변경',
  locale_published: '언어 공개',
  locale_unpublished: '언어 비공개 전환',
  consent_draft_saved: '안내 초안 저장',
  consent_draft_deleted: '안내 초안 삭제',
  consent_activated: '안내 버전 활성화',
  cancelled: '주문 취소',
  order_expired: '입금 기한 만료로 자동 취소',
  order_cancelled_no_deposit: '입금 없음 확인 후 취소',
  late_deposit_reinstated: '취소 후 입금 확인 · 주문 재개',
  late_deposit_refund_due: '취소 후 입금 확인 · 환불 예정',
  late_deposit_refunded: '취소 후 입금 환불 완료',
  refund_requested: '환불 요청',
  refund_review_started: '환불 검토 시작',
  refund_approved: '환불 승인 (송금 전)',
  refund_rejected: '환불 요청 거절',
  refund_completed: '환불 송금 완료 기록',
  refund_hold_noted: '환불 지연 사유 기록',
  account_closed: '회원 탈퇴 (이용 종료)',
  account_identity_removed: '탈퇴 계정 로그인 정보 삭제',
  holiday_added: '공휴일 추가',
  holiday_removed: '공휴일 삭제',
  holiday_year_confirmed: '연도별 공휴일 확인',
  retention_checked: '보존기간 점검 (삭제 없음)',
  retention_hold_added: '보존 보류 등록',
  retention_hold_released: '보존 보류 해제',
  readiness_updated: '판매 준비 항목 변경',
  external_offer_saved: '판매 링크 저장',
  external_offer_checked: '판매 링크 확인',
  external_offer_removed: '판매 링크 삭제',
  external_listing_saved: '판매 상품 페이지 저장',
  external_listing_checked: '판매 상품 페이지 확인',
  external_listing_reset: '판매 상품 페이지를 처음 값으로 되돌림',
  ai_support_saved: 'AI 전화상담 설정 변경',
  mcp_settings_saved: 'AI 상담 정보 조회 설정 변경',
  mcp_key_added: 'AI 상담 연결 키 등록',
  mcp_key_revoked: 'AI 상담 연결 키 폐기',
  mcp_prices_checked: 'AI 상담용 판매처 가격 비교',
  sale_controls_saved: '전체·언어별 판매 설정 변경',
  search_settings_saved: '검색·AI 노출 설정 변경',
  search_engine_noted: '검색엔진 등록 상태 기록',
  site_switch: '사이트 운영 스위치 변경',
  site_settings_saved: '사이트 설정 변경',
  content_started: '콘텐츠 초안 만들기',
  content_published: '콘텐츠 공개',
  content_scheduled: '콘텐츠 공개 예약',
  content_schedule_cancelled: '콘텐츠 공개 예약 취소',
  content_discarded: '콘텐츠 초안 버리기',
  content_shown: '콘텐츠 보이기·숨기기',
  content_arranged: '프로젝트 순서 변경',
  media_added: '파일 올리기',
  media_changed: '파일 정보 변경',
  media_shared: '상품 그림 공개 저장소 반영',
  policy_started: '정책 초안 만들기',
  policy_moved: '정책 상태 변경',
  policy_scheduled: '정책 공개 예약',
  policy_schedule_cancelled: '정책 공개 예약 취소',
  policy_published: '정책 공개',
  policy_release_approved: '정책 12종 승인',
  policy_release_withdrawn: '정책 12종 승인 취소',
  policy_release_published: '정책 12종 동시 공개',
  app_saved: '앱 정보 저장',
  app_shown: '앱 안내 공개',
  app_hidden: '앱 안내 숨기기',
  app_document_started: '앱 문서 초안 만들기',
  app_document_origin: '앱 문서의 이전 시행본 등록',
  app_document_moved: '앱 문서 상태 변경',
  app_document_scheduled: '앱 문서 공개 예약',
  app_document_schedule_cancelled: '앱 문서 공개 예약 취소',
  app_document_published: '앱 문서 공개',
  app_documents_together: '앱 문서 함께 공개',
  policy_release_restored: '정책 12종 이전 공개본으로 복원',
  legal_display_updated: '일본 법정표시 보이기·숨기기',
  legal_published_with_release: '일본 법정표시를 정책과 함께 공개',
  card_payment_completed: '카드 결제 완료',
  card_refund_sent: '카드 환불 요청 보냄',
  card_partial_refund_sent: '카드 부분 환불 요청 보냄',
  card_refund_completed: '카드 환불 완료',
  card_dispute_opened: '카드 결제 이의 제기',
  card_dispute_reversed: '카드 결제 이의 제기 해제',
  card_product_mapped: '결제사 상품 연결 변경',
  card_refund_days: '카드 환불 기간 변경',
  download_receipt_verified: '파일 수신 확인',
  download_failed: '파일 수신 실패',
  download_ambiguous: '파일 수신 불명확',
  admin_grant_insert: '운영 권한 부여',
  admin_grant_update: '운영 권한 변경',
  admin_grant_delete: '운영 권한 삭제',
  studio_mfa_attempt: '2단계 인증 시도',
  studio_mfa_locked: '2단계 인증 잠금',
  studio_mfa_verified: '2단계 인증 완료',
  studio_mfa_factor_approved: '인증 앱 승인',
  studio_mfa_factor_renamed: '인증 앱 이름 변경',
  studio_mfa_replacement_started: '인증 앱 교체 시작',
  studio_mfa_factor_revoked: '인증 앱 승인 해제',
  studio_mfa_factor_unenrolled: '인증 서버에서 인증 앱 제거',
  studio_mfa_replacement_completed: '인증 앱 교체 완료',
  studio_mfa_replacement_cancelled: '인증 앱 교체 취소',
  studio_mfa_replacement_expired: '인증 앱 교체 만료',
  studio_mfa_spare_started: '예비 인증 앱 추가 시작',
  studio_mfa_spare_completed: '예비 인증 앱 추가 완료',
  studio_mfa_spare_cancelled: '예비 인증 앱 추가 취소',
  studio_mfa_spare_expired: '예비 인증 앱 추가 기간 만료',
  studio_unregistered_aal2: '앱 밖에서 올린 인증 세션 거부',
};

export const auditKinds = Object.keys(labels);
export const auditLabel = (kind: string) => labels[kind] ?? kind;

/** 작업 종류: every kind belongs to one, the first that fits. */
export const auditGroups = {
  access: { label: '로그인·관리자 권한', fits: /^(studio_|admin_)/ },
  product: { label: '상품·콘텐츠', fits: /^(product_|import_|series_|content_)/ },
  media: { label: '미디어', fits: /^media_/ },
  sale: { label: '판매 링크·판매 설정', fits: /^(external_|sale_|readiness_)/ },
  policy: { label: '정책·일본 법정표시', fits: /^(policy_|legal_|consent_)/ },
  app: { label: '앱 문서', fits: /^app_/ },
  seller: { label: '사업자 정보', fits: /^(seller_|pending_)/ },
  assistant: { label: 'AI 고객상담', fits: /^(ai_|mcp_)/ },
  site: { label: '사이트·언어·검색 설정', fits: /^(site_|locale_|search_|holiday_|retention_)/ },
  order: { label: '주문·결제·환불', fits: /./ },
} as const;
export type AuditGroup = keyof typeof auditGroups;
const groupNames = Object.keys(auditGroups) as AuditGroup[];
export const isAuditGroup = (value: unknown): value is AuditGroup => groupNames.includes(value as AuditGroup);
export const auditGroup = (kind: string): AuditGroup => groupNames.find((name) => auditGroups[name].fits.test(kind))!;
export const kindsOf = (group: AuditGroup) => auditKinds.filter((kind) => auditGroup(kind) === group);

// An entry is written together with the change it tells of, so most of them mean that it was done. These tell of something else.
const failing = ['operator_notification_failed', 'download_failed', 'studio_mfa_locked', 'studio_unregistered_aal2'];
/** Asked or begun; whether it came about is not in the entry. */
const unsure = ['studio_mfa_attempt', 'download_ambiguous', 'card_refund_sent', 'card_partial_refund_sent'];
const checks = ['external_offer_checked', 'external_listing_checked'];
export const auditResults = { ok: '성공', fail: '실패', part: '일부 성공', unknown: '확인 불가' } as const;
export type AuditResult = keyof typeof auditResults;
export const isAuditResult = (value: unknown): value is AuditResult => typeof value === 'string' && Object.hasOwn(auditResults, value);
type Detail = Record<string, unknown> | null | undefined;
export const auditResult = (kind: string, detail: Detail): AuditResult => failing.includes(kind) ? 'fail' : unsure.includes(kind) || !Object.hasOwn(labels, kind) ? 'unknown'
  : checks.includes(kind) ? (detail?.ok === true ? 'ok' : detail?.ok === false ? 'fail' : 'unknown') : kind === 'import_batch_close' ? (detail?.state === 'finished' ? 'ok' : detail?.state === 'stopped' ? 'part' : 'unknown') : 'ok';
/** The same rule as a condition for the database (PostgREST `or`). */
export const auditResultQuery = (result: AuditResult): string => ({
  fail: `kind.in.(${failing.join(',')}),and(kind.in.(${checks.join(',')}),detail->>ok.eq.false)`,
  part: 'and(kind.eq.import_batch_close,detail->>state.eq.stopped)',
  unknown: `kind.in.(${unsure.join(',')}),kind.not.in.(${auditKinds.join(',')}),and(kind.in.(${checks.join(',')}),detail->>ok.is.null),and(kind.eq.import_batch_close,or(detail->>state.is.null,detail->>state.not.in.(finished,stopped)))`,
  ok: `and(kind.in.(${auditKinds.filter((kind) => ![...failing, ...unsure, ...checks, 'import_batch_close'].includes(kind)).join(',')})),and(kind.in.(${checks.join(',')}),detail->>ok.eq.true),and(kind.eq.import_batch_close,detail->>state.eq.finished)`,
})[result];

const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** Who did it: an account is only ever named by the start of its id. */
export const auditWho = (actor: string | null, me?: string) => (!actor ? '자동 또는 시스템' : actor === me ? '나' : `계정 ${actor.slice(0, 8)}…`);

/** The names of goods by key, for the column 대상. */
export type AuditNames = ReadonlyMap<string, string>;
const word = (value: unknown) => (typeof value === 'string' && value ? value : '');
const places = { home: '홈페이지', site: '사이트 문구', project: '프로젝트', product: '상품', series: '시리즈', edition: '교재 종류', colour: '다이어리 색상', category: '분류', collection: '시리즈', item: '상품', pdf: 'PDF' } as Record<string, string>;
const languages: Record<string, string> = { ko: '한국어', en: '영어', ja: '일본어' };
const policies: Record<string, string> = { terms: '이용약관', privacy: '개인정보 처리방침', refund: '환불 정책', license: '이용 허락', legal: '일본 법정표시' };
/** What it was about, in words, and the screen that shows it. `href` is missing where there is no such screen. */
export function auditTarget(kind: string, detail: Detail, names: AuditNames = new Map()): { text: string; href?: string } {
  const at = (key: string) => word(detail?.[key]), slug = at('slug'), key = at('key'), group = auditGroup(kind), find = (name: string) => `${studioCatalogPath}?q=${encodeURIComponent(name)}`;
  if (group === 'access') return { text: '', href: studioSecurityPath };
  if (kind.startsWith('content_')) {
    const place = at('kind'), name = [places[place] ?? place, names.get(key) ?? (key === place ? '' : key)].filter(Boolean).join(' · ');
    return { text: name, href: !key ? undefined : place === 'home' || place === 'site' ? studioPath('home') : place === 'project' ? studioProjectPath(key) : place === 'item' || place === 'pdf' ? studioRegisterOpen(key) : place === 'category' || place === 'collection' ? studioGoodsPath(place, key) : ['product', 'series', 'edition', 'colour'].includes(place) ? studioTextPath(place as 'product', key) : undefined };
  }
  if (group === 'policy') { const policy = at('policy'), id = at('document'); return { text: [policies[policy] ?? (kind.startsWith('legal_') ? policies.legal : policy), languages[at('locale')]].filter(Boolean).join(' · '), href: kind.startsWith('legal_') || policy === 'legal' ? studioLegalPath : idPattern.test(id) ? studioPolicyPath(id) : studioPoliciesPath }; }
  if (group === 'app') { const app = at('app'), id = at('document'); return { text: [app, at('document_kind'), languages[at('locale')]].filter(Boolean).join(' · '), href: /^[a-z0-9-]+$/.test(app) ? studioAppPath(app, idPattern.test(id) ? id : undefined) : studioPath('apps') }; }
  if (group === 'sale') return { text: slug ? names.get(slug) ?? slug : kind.startsWith('external_listing') ? at('id') : '', href: kind === 'readiness_updated' ? studioReadinessPath : studioPath('links') };
  if (slug) return { text: names.get(slug) ?? slug, href: find(slug) };
  if (group === 'media') return { text: '', href: studioPath('media') };
  if (group === 'seller') return { text: '', href: studioSellerPath };
  if (group === 'assistant') return { text: '', href: kind.startsWith('ai_') ? studioSellerPath : studioAssistantPath };
  if (kind.startsWith('locale_')) return { text: languages[at('locale')] ?? at('locale'), href: studioLanguagesPath };
  if (kind.startsWith('search_')) return { text: at('engine'), href: studioSearchPath };
  if (kind.startsWith('site_')) return { text: at('name'), href: studioSitePath };
  return { text: at('series') };
}

// What an entry may hold is decided by the database. Whatever it is, this is not shown in full.
const secret = /(token|secret|password|passwd|otp|totp|recovery|api_?key|key_hash|private|credential|cookie|authorization)/i;
export const maskText = (text: string) => text
  .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '(이메일 가림)')
  .replace(/(https?:\/\/[^\s"'?#]+)[?#][^\s"']*/g, '$1?…')
  .replace(/\b([0-9a-f]{8})-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '$1…')
  .replace(/(?<![\w.-])(?:\+82[ -]?\d{1,2}|0\d{1,2})[ -]?\d{3,4}[ -]?\d{4}(?![\w-])/g, '(전화번호 가림)')
  .replace(/[A-Za-z0-9_-]{8,}(?:\.[A-Za-z0-9_-]{8,}){2}/g, '(인증값 가림)')
  .replace(/\b([A-Za-z0-9]{8})(?=[A-Za-z0-9_]*\d)[A-Za-z0-9_]{24,}\b/g, '$1…');
const keyNames: Record<string, string> = { slug: '상품 주소 이름', key: '주소 이름', kind: '종류', id: '번호', locale: '언어', version: '버전', publish_at: '공개 시각', effective_on: '시행일', fields: '바뀐 항목', revision: '저장 순번', platform: '판매처', state: '상태', url: '주소', url_changed: '주소 변경', ok: '열림 확인', note: '메모', bytes: '크기(바이트)', archived: '보관', visible: '보이기', footer: '하단 링크', shared: '공개 저장소', count: '개수', bulk: '일괄 작업', batch: '묶음', items: '항목 수', restored_from: '되돌린 기록', on: '켜짐', name: '이름', document: '문서', policy: '정책', release: '묶음 공개', reason: '사유', factor: '인증 앱', attempt: '시도 횟수', user: '계정', revoked: '해제됨', enroll_until: '등록 기한', all: '전체', ko: '한국어', en: '영어', ja: '일본어', days: '일수', different: '가격이 다른 상품', versions: '옵션 수', amount_krw: '금액(원)', series: '시리즈', category: '분류', status: '상태', order: '순서', app: '앱', document_kind: '문서 종류', session: '로그인', new_factor: '새 인증 앱', indexing: '검색 노출', ai_search: 'AI 검색', ai_training: 'AI 학습', google_extended: 'Google AI', engine: '검색엔진', accepted_missing: '비어 있어도 공개한 항목', free: '무료 상품', outside_free: '외부 무료 상품', data: '저장한 값', documents: '문서', field: '항목' };
const values: Record<string, string> = { draft: '초안', published: '공개', archived: '보관', shown: '보임', hidden: '숨김', on_sale: '판매 중', preparing: '준비 중', stopped: '중단', ended: '종료', scheduled: '예약', retired: '이전 버전', discarded: '버림', approved: '승인', review: '검토', active: '사용', open: '진행 중', finished: '마침', ...languages };
export const auditValue = (key: string, value: unknown): string => value === null || value === undefined ? '없음' : secret.test(key) ? '(가림)' : typeof value === 'boolean' ? (value ? '예' : '아니오') : typeof value === 'number' ? value.toLocaleString('ko-KR')
  : typeof value === 'string' ? values[value] ?? maskText(value) : Array.isArray(value) && value.every((one) => typeof one === 'string') ? value.map((one) => maskText(one)).join(', ') || '없음'
  : maskText(JSON.stringify(value, (name, one: unknown) => (name && secret.test(name) && typeof one !== 'boolean' ? '(가림)' : one)));
/** What was kept of it, line by line. Before and after stand together where both were kept, and nowhere else. */
export function auditLines(detail: Detail): { change: { before: string; after: string } | null; lines: { name: string; value: string }[] } {
  const all = detail ?? {}, pair = (['from', 'to'] as const).every((key) => key in all) ? ['from', 'to'] : (['before', 'after'] as const).every((key) => key in all) ? ['before', 'after'] : null;
  return { change: pair && { before: auditValue(pair[0], all[pair[0]]), after: auditValue(pair[1], all[pair[1]]) }, lines: Object.entries(all).filter(([key]) => !pair?.includes(key)).map(([key, value]) => ({ name: keyNames[key] ?? key, value: auditValue(key, value) })) };
}

type Entry = { kind: string; actor: string | null; occurred_at: string };
/** Three or more of one kind by one person, each within five seconds of the next: one piece of work, shown as one line. */
export function auditBundles<T extends Entry>(rows: readonly T[]): T[][] {
  const runs: T[][] = [];
  for (const row of rows) { const run = runs.at(-1), last = run?.at(-1); if (last && last.kind === row.kind && last.actor === row.actor && Math.abs(Date.parse(last.occurred_at) - Date.parse(row.occurred_at)) <= 5000) run!.push(row); else runs.push([row]); }
  return runs.flatMap((run) => (run.length >= 3 ? [run] : run.map((row) => [row])));
}

/** What the database does not record today. Said on the screen, so that a missing line is not read as “it did not happen”. */
export const notRecorded = ['Google 로그인과 로그아웃 (2단계 인증 완료, 시도, 잠금은 기록함)', '상품·콘텐츠·정책·앱 문서의 초안 저장 (공개, 예약, 숨김은 기록함)', '새로 등록한 상품의 가격 변경 전후 값 (공개한 버전 번호만 기록함)', '판매 링크의 바꾸기 전 주소 (바뀌었는지만 기록함)', '사업자 정보의 바꾸기 전 값 (바뀐 항목 이름만 기록함)', '저장하다 실패하거나 거절된 작업', '접속한 기기와 IP 주소'] as const;
/** A word to look for among targets: only what a key can hold goes into the question to the database. */
export const auditKey = (text: string) => text.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 60);
