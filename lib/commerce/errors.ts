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
  CN_NOT_AWAITING_PAYMENT: '입금 대기 중인 주문만 처리할 수 있습니다.',
  CN_PAYMENT_EXPIRED: '입금 기한이 지나 주문이 자동으로 취소되었습니다. 이미 입금하셨다면 주문번호와 함께 문의해 주세요.',
  CN_ORDER_EXPIRED: '입금 기한이 지나 이 주문은 확인 대신 자동 취소되었습니다. 실제로 입금이 들어왔다면 아래 ‘취소 후 입금’에 기록해 주세요.',
  CN_NOT_CANCELLED: '취소된 주문에만 취소 후 입금을 기록할 수 있습니다.',
  CN_REINSTATE_NOT_ALLOWED: '고객이 직접 취소한 주문은 다시 열 수 없습니다. 환불할 입금으로 기록해 주세요.',
  CN_OPEN_ORDER_EXISTS: '고객이 같은 상품을 이미 다시 주문했습니다. 이 주문은 다시 열 수 없으니 환불할 입금으로 기록해 주세요.',
  CN_NO_REFUND_DUE: '환불할 입금으로 기록된 내역이 없습니다.',
  CN_CHECK_REQUIRED: '확인 항목을 체크해 주세요.',
  CN_MATCH_REQUIRED: '입금 금액과 주문 금액의 일치 여부를 확인해 주세요.',
  CN_REASON_REQUIRED: '요청 사유를 선택해 주세요.',
  CN_CHANGE_OF_MIND_RESTRICTED: '단순 변심 환불은 제한됩니다. 교재에 문제가 있다면 구제 요청을 선택해 주세요.',
  CN_NOT_PAID: '입금이 확인된 교재만 받을 수 있습니다.',
  CN_ATTEMPT_ACTIVE: '이미 진행 중인 요청이 있습니다. 잠시 후 다시 시도해 주세요.',
  CN_ATTEMPT_NOT_FOUND: '다운로드 요청을 찾을 수 없습니다.',
  CN_ATTEMPT_OTHER_SESSION: '현재 로그인 세션의 다운로드 요청이 필요합니다.',
  CN_ATTEMPT_UNUSABLE: '이 요청으로 파일을 받을 수 없습니다.',
  CN_DELIVERY_UNAVAILABLE: '파일 전송을 준비하지 못했습니다. 잠시 후 다시 시도해 주세요.',
  CN_NOTICE_REQUIRED: '적용 중인 구매 안내와 다운로드 안내가 모두 있어야 공개할 수 있습니다.',
  CN_PRICE_CHANGED: '교재 가격이 바뀌었습니다. 바뀐 가격을 확인한 뒤 다시 주문해 주세요.',
  CN_PRICE_INVALID: '가격은 1원 이상 1,000만 원 이하의 정수로 입력해 주세요.',
  CN_DEPOSITOR_REQUIRED: '입금자명을 1~40자로 입력해 주세요.',
  CN_ACCOUNT_REQUIRED: '입금할 은행을 선택해 주세요.',
  CN_ACCOUNT_UNAVAILABLE: '선택한 입금 계좌를 지금은 사용할 수 없습니다. 다른 은행을 선택해 주세요.',
  CN_NO_PAYMENT_ACCOUNT: '입금 계좌가 준비되지 않아 지금은 계좌이체 주문을 받지 않습니다.',
  CN_AMOUNT_MISMATCH: '입력한 입금 금액이 주문 금액과 다릅니다. 실제 입금 내역을 다시 확인해 주세요.',
  CN_ACCOUNT_INVALID: '은행명(1~40자), 계좌번호(숫자와 하이픈, 6~40자), 예금주(1~60자)를 확인해 주세요.',
  CN_ACCOUNT_NOT_FOUND: '입금 계좌를 찾을 수 없습니다.',
  CN_ACCOUNT_ARCHIVED: '보관된 계좌는 바꿀 수 없습니다. 새 계좌를 추가해 주세요.',
  CN_ACCOUNT_ACTIVE: '사용 중인 계좌는 삭제할 수 없습니다. 먼저 사용 중지해 주세요.',
  CN_ACCOUNT_REFERENCED: '주문에 쓰인 계좌는 삭제할 수 없습니다. 대신 보관해 주세요.',
  CN_SLUG_IMMUTABLE: '상품 주소는 바꿀 수 없습니다.',
  CN_REQUEST_CONFLICT: '다른 운영자가 만든 요청입니다. 화면을 새로 고친 뒤 다시 시도해 주세요.',
  CN_CATEGORY_NOT_FOUND: '없는 분류입니다.',
  CN_CATEGORY_ARCHIVED: '보관한 분류에는 새 상품을 만들거나 옮길 수 없습니다.',
  CN_CATEGORY_INVALID: '분류 코드는 영문 소문자로 시작하는 영문 소문자·숫자 2~20자, 이름은 1~40자여야 합니다.',
  CN_CATEGORY_TAKEN: '이미 있는 분류 코드입니다.',
  CN_CATEGORY_LOCKED: '상품 주소에 이미 쓰인 분류(또는 기본 분류)는 코드와 종류를 바꿀 수 없습니다.',
  CN_CATEGORY_REFERENCED: '상품이 있거나 주소 번호를 쓴 분류(또는 기본 분류)는 지울 수 없습니다. 보관해 주세요.',
  CN_CATEGORY_NOT_SELLABLE: '폰트 분류는 파일·라이선스 절차가 준비될 때까지 공개하거나 판매할 수 없습니다.',
  CN_DIARY_FIELDS: '다이어리 정보를 확인해 주세요. 기간 1~60개월, 날짜 범위는 날짜 있는 다이어리에만(끝은 시작부터 10년 이내, 월은 시작·끝을 함께), 기간은 날짜 범위와 맞아야 하며, 색상 40자 이내이고 다이어리 분류에만 적을 수 있습니다.',
  CN_ISSUE_FIELDS: '월호 정보를 확인해 주세요. 월은 1~12, 연도는 월과 함께만 적을 수 있고 교재 분류에만 적을 수 있습니다.',
  CN_PRODUCT_FIELDS: '제목(1~200자), 소개(2000자 이내), 표시 순서(0~100000)를 확인해 주세요. 공개된 상품에는 소개가 필요합니다.',
  CN_COVER_INVALID: '표지는 JPEG·PNG·WebP 2MB 이하로, 이 상품의 표지 폴더에 올린 파일이어야 합니다.',
  CN_ASSET_INVALID: '교재 파일 정보(이 상품 폴더의 PDF, 크기, SHA-256)가 올바르지 않습니다.',
  CN_NOTIFICATION_NOT_FOUND: '이 주문에는 운영자 입금 알림 기록이 없습니다. 고객이 “입금했습니다”를 누른 주문만 알림을 보냅니다.',
  CN_NOTIFICATION_SENT: '텔레그램이 이미 이 알림을 받았습니다. 다시 보내지 않습니다.',
  CN_NOTIFICATION_BUSY: '알림을 보내는 중입니다. 잠시 후 상태를 다시 확인해 주세요.',
  CN_SELLER_INVALID: '입력한 판매자·고객지원 정보의 형식이 올바르지 않습니다. 표시된 항목을 확인해 주세요. 아무것도 저장되지 않았습니다.',
  CN_SELLER_FIELDS: '판매자·고객지원 정보를 저장하지 못했습니다 (요청 형식 오류). 페이지를 새로 고친 뒤 다시 시도해 주세요.',
  CN_CONSENT_FIELDS: '안내 버전 ID나 종류가 올바르지 않습니다. 아무것도 저장되지 않았습니다.',
  CN_CONSENT_TEXT: '안내 제목이나 본문의 형식이 올바르지 않습니다 (길이, 보이지 않는 제어 문자). 아무것도 저장되지 않았습니다.',
  CN_CONSENT_ID_TAKEN: '이미 있는 버전 ID입니다. 버전 ID는 한 번만 쓸 수 있으니 새 ID를 적어 주세요. 아무것도 저장되지 않았습니다.',
  CN_CONSENT_NOT_DRAFT: '초안이 아닌 버전입니다. 활성화되었거나 보관된 안내는 고칠 수 없습니다. 페이지를 새로 고쳐 주세요. 아무것도 바뀌지 않았습니다.',
  CN_CONSENT_STALE: '그 사이 이 안내가 바뀌었습니다 (다른 화면에서 저장·활성화됨). 페이지를 새로 고쳐 최신 상태를 확인해 주세요. 아무것도 바뀌지 않았습니다.',
  CN_CONSENT_NOTE: '승인 기록을 1~500자로 적어 주세요. 아무것도 활성화되지 않았습니다.',
  CN_SELLER_STALE: '그 사이 다른 화면에서 판매자 정보가 저장되었습니다. 페이지를 새로 고쳐 최신 값을 확인한 뒤 다시 저장해 주세요. 이번 입력은 저장되지 않았습니다.',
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
