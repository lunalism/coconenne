// Labels for audit_events kinds shown in the read-only /studio/audit tab.
const labels: Record<string, string> = {
  order_created: '주문 생성',
  payment_confirmed: '입금 확인',
  product_status: '상품 상태 변경',
  cancelled: '주문 취소',
  refund_requested: '환불 요청',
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
  studio_unregistered_aal2: '앱 밖에서 올린 인증 세션 거부',
};

export const auditKinds = Object.keys(labels);
export const auditLabel = (kind: string) => labels[kind] ?? kind;
