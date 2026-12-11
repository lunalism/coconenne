// Database functions raise stable CN_* codes. Pages render only these mapped
// messages, never arbitrary text from the URL.
const messages: Record<string, string> = {
  CN_AUTH_REQUIRED: '로그인이 필요합니다.',
  CN_GOOGLE_REQUIRED: 'Google 계정으로 로그인해 주세요.',
  CN_SESSION_REQUIRED: '로그인 세션을 확인할 수 없습니다. 다시 로그인해 주세요.',
  CN_SESSION_REVOKED: '로그아웃되었거나 만료된 세션입니다. 다시 로그인해 주세요.',
  CN_CONSENT_REQUIRED: '안내 내용을 확인하고 동의해 주세요.',
  CN_CONSENT_INVALID: '현재 적용 중인 안내 버전이 아닙니다. 화면을 새로 고친 뒤 다시 확인해 주세요.',
  CN_ASSET_UNVERIFIED: '등록된 파일의 크기와 해시 검증을 통과해야 공개할 수 있습니다.',
  CN_ADMIN_REQUIRED: '운영자 권한이 필요합니다.',
  CN_ENROLL_CLOSED: '인증 앱 등록 기간이 아닙니다. 운영 설정에서 등록 기간을 연 뒤 다시 시도해 주세요.',
  CN_ENROLL_WINDOW_TOO_LONG: '등록 기간은 24시간 이내로만 열 수 있습니다.',
  CN_MFA_FACTOR_LIMIT: '인증 앱은 두 개까지 등록할 수 있습니다.',
  CN_MFA_FACTOR_INVALID: '확인할 수 없는 인증 앱입니다. 등록을 처음부터 다시 진행해 주세요.',
  CN_MFA_SESSION_INVALID: '인증 확인을 마치지 못했습니다. 다시 시도해 주세요.',
  CN_REPLACE_SAME: '유지할 인증 앱과 교체할 인증 앱은 서로 달라야 합니다.',
  CN_REPLACE_OPEN: '이미 진행 중인 인증 앱 교체가 있습니다. 먼저 마치거나 취소해 주세요.',
  CN_REPLACE_NOT_FOUND: '진행 중인 인증 앱 교체를 찾을 수 없습니다.',
  CN_REPLACE_SESSION: '교체를 시작한 로그인 세션에서만 계속할 수 있습니다. 취소한 뒤 다시 시작해 주세요.',
  CN_REPLACE_CLOSED: '이미 끝났거나 취소된 교체입니다.',
  CN_REPLACE_EXPIRED: '교체 허용 시간(15분)이 지났습니다. 처음부터 다시 시작해 주세요.',
  CN_REPLACE_FACTOR_PRESENT: '인증 서버에서 아직 제거되지 않았습니다. 잠시 후 다시 시도해 주세요.',
  CN_REPLACE_UNENROLL_FAILED: '인증 서버에서 이전 인증 앱을 제거하지 못했습니다. 이전 인증 앱의 운영 화면 승인은 이미 해제되었습니다. 다시 시도해 주세요.',
  CN_MFA_CODE_FORMAT: '인증 앱에 표시된 6자리 숫자를 입력해 주세요.',
  CN_MFA_CODE_WRONG: '코드가 맞지 않거나 만료되었습니다. 유지할 인증 앱의 현재 코드를 입력해 주세요.',
  CN_MFA_LOCKED: '확인 시도 횟수를 넘었습니다. 15분 뒤 다시 시도해 주세요.',
  CN_LABEL_INVALID: '인증 앱 이름은 1~40자로 입력해 주세요.',
  CN_LABEL_TAKEN: '이미 다른 인증 앱에 쓰고 있는 이름입니다. 구분되는 이름을 입력해 주세요.',
  CN_PRODUCT_UNAVAILABLE: '지금은 주문할 수 없는 교재입니다.',
  CN_PRODUCT_NOT_FOUND: '교재를 찾을 수 없습니다.',
  CN_PRODUCT_INCOMPLETE: '가격과 파일 버전이 등록된 교재만 공개할 수 있습니다.',
  CN_INVALID_STATUS: '잘못된 상태 값입니다.',
  CN_ORDER_NOT_FOUND: '해당 주문에 접근할 수 없습니다.',
  CN_EVIDENCE_REQUIRED: '입금 확인 참조 메모를 입력해 주세요.',
  CN_NOT_AWAITING_PAYMENT: '입금 대기 주문만 확인할 수 있습니다.',
  CN_MATCH_REQUIRED: '입금 금액과 주문 금액의 일치 여부를 확인해 주세요.',
  CN_REASON_REQUIRED: '요청 사유를 선택해 주세요.',
  CN_CHANGE_OF_MIND_RESTRICTED: '단순 변심 환불은 제한됩니다. 교재에 문제가 있다면 구제 요청을 선택해 주세요.',
  CN_NOT_PAID: '입금이 확인된 교재만 받을 수 있습니다.',
  CN_ATTEMPT_ACTIVE: '이미 진행 중인 요청이 있습니다. 잠시 후 다시 시도해 주세요.',
  CN_ATTEMPT_NOT_FOUND: '다운로드 요청을 찾을 수 없습니다.',
  CN_ATTEMPT_OTHER_SESSION: '현재 로그인 세션의 다운로드 요청이 필요합니다.',
  CN_ATTEMPT_UNUSABLE: '이 요청으로 파일을 받을 수 없습니다.',
  CN_DELIVERY_UNAVAILABLE: '파일 전송을 준비하지 못했습니다. 잠시 후 다시 시도해 주세요.',
  CN_UNKNOWN: '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.',
};

export function errorCode(error: unknown): string {
  const text = typeof error === 'object' && error !== null && 'message' in error ? String(error.message) : '';
  const code = /CN_[A-Z_]+/.exec(text)?.[0];
  return code && code in messages ? code : 'CN_UNKNOWN';
}

export function errorMessage(code: unknown): string | undefined {
  return typeof code === 'string' && code in messages ? messages[code] : undefined;
}

export function errorStatus(code: string) {
  if (code === 'CN_AUTH_REQUIRED' || code === 'CN_SESSION_REQUIRED' || code === 'CN_SESSION_REVOKED' || code === 'CN_GOOGLE_REQUIRED') return 401;
  if (code === 'CN_ADMIN_REQUIRED' || code === 'CN_ATTEMPT_OTHER_SESSION') return 403;
  if (code === 'CN_ORDER_NOT_FOUND' || code === 'CN_ATTEMPT_NOT_FOUND') return 404;
  if (code === 'CN_UNKNOWN' || code === 'CN_DELIVERY_UNAVAILABLE') return 500;
  return 409;
}
