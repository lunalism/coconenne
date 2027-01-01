// What the import screen says about one file (P0-02). The words come from what is stored, not from what the browser believes: the database is
// asked at the end of a run and before every retry. Pure module.
export type ImportState = 'reading' | 'ready' | 'working' | 'done' | 'failed' | 'unsure' | 'known' | 'extra';
export type Stage = 'read' | 'pictures' | 'draft' | 'check';
export const stages: readonly (readonly [Stage, string])[] = [['read', 'PDF 읽기'], ['pictures', '그림 올리기'], ['draft', '초안 저장'], ['check', '서버에서 확인']];

export type Told = { state: ImportState; /** Pictures stored for it. */ sent: number; /** Pictures it needs. */ wanted: number };
/** success: the draft is there. partial: pictures are stored, no draft. failure: nothing is. unknown: nobody could look. */
export type Result = 'success' | 'partial' | 'failure' | 'unknown' | null;
export const resultOf = ({ state, sent }: Told): Result => (state === 'done' ? 'success' : state === 'unsure' ? 'unknown' : state === 'failed' ? (sent > 0 ? 'partial' : 'failure') : null);
export function stateWords(told: Told): string {
  const result = resultOf(told);
  if (result === 'success') return '초안으로 저장됨';
  if (result === 'partial') return `일부만 저장됨 · 그림 ${told.sent}/${Math.max(told.wanted, told.sent)}장, 상품 초안 없음`;
  if (result === 'failure') return '실패 · 저장된 것 없음';
  if (result === 'unknown') return '확인 불가 · 저장되었는지 모름';
  return { reading: '읽는 중', ready: '준비됨', working: '처리 중', known: '이미 등록된 파일', extra: '확인만 함' }[told.state as 'reading' | 'ready' | 'working' | 'known' | 'extra'];
}

/** What the database answered about a file whose saving did not end well, or whose answer was lost. */
export function settled(stored: 'saved' | 'other' | 'none' | null, before: ImportState): { state: ImportState; said?: string } {
  if (stored === 'saved') return { state: 'done', said: '서버에서 확인했습니다. 초안이 저장되어 있습니다.' };
  if (stored === null) return { state: before === 'done' ? 'done' : 'unsure', said: before === 'done' ? '저장했다는 답을 받았습니다. 다시 읽어 확인하지는 못했습니다.' : '서버의 답을 받지 못했고, 저장되었는지도 읽지 못했습니다. 연결을 확인한 뒤 ‘서버에서 결과 확인’을 눌러 주세요.' };
  if (stored === 'other') return { state: 'failed', said: '같은 주소 이름에 다른 PDF가 이미 등록되어 있습니다. 덮어쓰지 않았습니다. 주소 이름을 바꾸거나 등록된 판본을 고쳐 주세요.' };
  return before === 'done' ? { state: 'failed', said: '서버에 초안이 없습니다. 다시 저장해 주세요.' } : { state: 'failed' };
}

/** Files taken up in this browser that never became a draft: told when the page is opened again. */
export type Unfinished = { scope: string; sha: string; name: string; sent: number };
export function unfinishedOf(memory: Readonly<Record<string, unknown>>, scope: string, registered: Readonly<Record<string, string>>): Unfinished[] {
  return Object.entries(memory).flatMap(([sha, kept]) => { const one = kept as { name?: unknown; sent?: unknown } | null; if (!/^[0-9a-f]{64}$/.test(sha) || sha in registered || !one || typeof one !== 'object') return [];
    return [{ scope, sha, name: typeof one.name === 'string' && one.name ? one.name : '이름을 모르는 파일', sent: one.sent && typeof one.sent === 'object' ? Object.keys(one.sent).length : 0 }]; });
}
