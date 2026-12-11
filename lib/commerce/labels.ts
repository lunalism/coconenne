import type { AttemptRow } from './types';

/** Same wording as the demo: expiry is derived, never a silent success. */
export function attemptStateLabel(item: Pick<AttemptRow, 'state' | 'expires_at'>, now = new Date()) {
  if (item.state === 'issued' || item.state === 'transferring') {
    return new Date(item.expires_at) <= now ? (item.state === 'issued' ? '만료' : '확인 불가') : '수신 확인 대기';
  }
  return { receipt_verified: '전체 파일 수신 확인', failed: '실패 또는 중단', ambiguous: '확인 불가' }[item.state];
}

export const isUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
