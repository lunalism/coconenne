// Public copies of pictures (P0-03): what Studio may call done. The words follow from what was checked, and a failure is never silence.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { goesOn, nothing, shareWords, stateOf, together, unknownShare, type Shared } from '../lib/goods/share-state.ts';

const one = (more: Partial<Shared>): Shared => { const next = { ...nothing, ...more }; return { ...next, state: more.state ?? stateOf(next) }; };

test('SHARE-01: removed, waiting, failed and unknown are four different things, and the worst one is told', () => {
  assert.equal(one({ removed: 7 }).state, 'clear');
  assert.equal(one({ removed: 40, left: { in: 0, out: 30 } }).state, 'waiting');
  assert.equal(one({ removed: 6, failedOut: 1, left: { in: 0, out: 1 } }).state, 'failed');
  assert.equal(one({ failedOut: 1, unsure: 1, left: { in: 0, out: 2 } }).state, 'unknown', 'what nobody could look at may still be there');
  assert.equal(one({ failedIn: 3, left: { in: 3, out: 0 } }).state, 'clear', 'a copy that is not made hides nothing');
  assert.equal(unknownShare.state, 'unknown');
});

test('SHARE-02: the words name the state and never promise more than was checked', () => {
  assert.equal(shareWords(nothing), null);
  const failed = shareWords(one({ failedOut: 2, left: { in: 0, out: 2 } }))!, unknown = shareWords(unknownShare)!, waiting = shareWords(one({ left: { in: 0, out: 5 } }))!, clear = shareWords(one({ removed: 7 }))!, cached = shareWords(one({ removed: 7, cached: 2 }))!;
  assert.deepEqual([failed.title, unknown.title, waiting.title, clear.title], ['삭제 실패', '확인 불가', '삭제 대기', '삭제 확인']);
  assert.deepEqual([failed.tone, unknown.tone, waiting.tone, clear.tone], ['wrong', 'wrong', 'info', 'ok']);
  for (const words of [failed, waiting]) assert.match(words.text, /정확한 그림 주소를 아는 사람은 아직 열 수 있습니다/);
  assert.match(clear.text, /7개.*남아 있지 않은 것을 확인.*비공개 원본은 지우지 않았습니다/); assert.match(cached.text, /2개는 전송망에 임시 사본/);
  for (const words of [failed, unknown, waiting]) assert.doesNotMatch(words.text, /정리했습니다|확인했습니다/);
  assert.equal(shareWords(one({})), null, 'nothing happened, nothing to say');
});

test('SHARE-03: it goes on by itself only while that helps; rounds are told as one', () => {
  assert.equal(goesOn(one({ removed: 40, left: { in: 0, out: 30 } })), true); assert.equal(goesOn(one({ left: { in: 9, out: 0 } })), true);
  for (const stop of [one({}), unknownShare, one({ failedOut: 1, left: { in: 0, out: 1 } }), one({ failedIn: 1, left: { in: 1, out: 0 } })]) assert.equal(goesOn(stop), false);
  const sum = together(one({ removed: 40, cached: 1, left: { in: 0, out: 30 } }), one({ removed: 30 }));
  assert.deepEqual([sum.state, sum.removed, sum.cached, sum.left.out], ['clear', 70, 1, 0]);
});
