// What is known about the public copies of pictures after a look, or after a round of work (lib/goods/share.ts), and how Studio says it.
// Nothing is called done that was not checked. Pure module.
/** off: no public storage here. clear: nothing is left. waiting: not taken up yet. failed: tried, and still there. unknown: nobody could look. */
export type ShareState = 'off' | 'clear' | 'waiting' | 'failed' | 'unknown';
export type Shared = {
  state: ShareState;
  /** Copies made and copies taken away in this round, each checked. */ added: number; removed: number;
  /** Tried without success. */ failedIn: number; failedOut: number;
  /** Asked for, but whether it is gone could not be read. */ unsure: number;
  /** Still to be done, those above included. */ left: { in: number; out: number };
  /** Gone from the storage, while the network in front of it still answered with its own copy. */ cached: number;
};
export const nothing: Shared = { state: 'off', added: 0, removed: 0, failedIn: 0, failedOut: 0, unsure: 0, left: { in: 0, out: 0 }, cached: 0 };
export const unknownShare: Shared = { ...nothing, state: 'unknown' };

/** Only what must leave decides the state: a picture that is not copied yet is shown through this site, and hides nothing. */
export function stateOf(one: Omit<Shared, 'state'>): ShareState {
  return one.unsure > 0 ? 'unknown' : one.failedOut > 0 ? 'failed' : one.left.out > 0 ? 'waiting' : 'clear';
}
/** Rounds one after another, told as one. What was still open after an earlier round is only what the last one left. */
export const together = (before: Shared | null, now: Shared): Shared => (before ? { ...now, added: before.added + now.added, removed: before.removed + now.removed, cached: before.cached + now.cached } : now);
/** Another round makes sense: there is something to do, and the last one got somewhere. */
export const goesOn = (one: Shared) => (one.state === 'waiting' || (one.state === 'clear' && one.left.in > 0)) && one.failedIn === 0;

export type ShareWords = { tone: 'ok' | 'info' | 'wrong'; title: string; text: string } | null;
export function shareWords(one: Shared): ShareWords {
  const kept = '비공개 원본은 지우지 않았습니다.', still = '홈페이지에는 이미 보이지 않지만, 정확한 그림 주소를 아는 사람은 아직 열 수 있습니다.';
  if (one.state === 'off') return null;
  if (one.state === 'unknown') return { tone: 'wrong', title: '확인 불가', text: `공개 저장소에 그림이 남아 있는지 확인하지 못했습니다.${one.unsure ? ` 확인하지 못한 그림 ${one.unsure}개.` : ''} 비공개로 바꾼 상품의 그림이 남아 있을 수 있습니다. 다시 확인해 주세요.` };
  if (one.state === 'failed') return { tone: 'wrong', title: '삭제 실패', text: `비공개로 바뀐 그림 ${one.left.out}개가 공개 저장소에 남아 있습니다. ${still} 다시 시도해 주세요.` };
  if (one.state === 'waiting') return { tone: 'info', title: '삭제 대기', text: `비공개로 바뀐 그림 ${one.left.out}개를 공개 저장소에서 빼야 합니다. ${still}` };
  const cached = one.cached ? ` 그중 ${one.cached}개는 전송망에 임시 사본이 남아 있어, 정확한 주소로는 얼마 동안 더 열릴 수 있습니다.` : '';
  if (one.removed) return { tone: 'ok', title: '삭제 확인', text: `비공개로 바뀐 그림 ${one.removed}개를 공개 저장소에서 뺐고, 남아 있지 않은 것을 확인했습니다. ${kept}${cached}` };
  if (one.left.in) return { tone: 'info', title: '그림 준비 중', text: `공개된 상품의 그림 ${one.left.in}개를 아직 공개 저장소에 넣지 못했습니다. 홈페이지에는 다른 경로로 그대로 보입니다.` };
  return one.added ? { tone: 'ok', title: '그림 준비됨', text: `공개된 상품의 그림 ${one.added}개를 공개 저장소에 넣었습니다.` } : null;
}
