// The import screen (P0-02): success, part of it, nothing, and not known are told apart, and the database decides which it is.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resultOf, settled, stateWords, unfinishedOf } from '../lib/goods/import-state.ts';

test('IMPORT-STATE-01: four results, each with its own words', () => {
  const of = (state: 'done' | 'failed' | 'unsure' | 'ready' | 'known', sent = 0) => ({ state, sent, wanted: 6 });
  assert.deepEqual([of('done', 6), of('failed', 3), of('failed'), of('unsure', 6), of('ready', 2), of('known')].map(resultOf), ['success', 'partial', 'failure', 'unknown', null, null]);
  assert.equal(stateWords(of('failed', 3)), '일부만 저장됨 · 그림 3/6장, 상품 초안 없음'); assert.equal(stateWords(of('failed')), '실패 · 저장된 것 없음');
  assert.match(stateWords(of('unsure', 6)), /확인 불가/); assert.equal(stateWords(of('ready', 2)), '준비됨');
});

test('IMPORT-STATE-02: what the database holds decides: a lost answer that was a success, a name taken by another file, a draft that is not there', () => {
  assert.equal(settled('saved', 'failed').state, 'done'); assert.equal(settled('saved', 'unsure').state, 'done');
  assert.equal(settled('none', 'failed').state, 'failed'); assert.equal(settled('none', 'unsure').state, 'failed');
  assert.deepEqual([settled('none', 'done').state, settled('none', 'done').said], ['failed', '서버에 초안이 없습니다. 다시 저장해 주세요.'], 'believed done, but not stored');
  assert.equal(settled('other', 'failed').state, 'failed'); assert.match(settled('other', 'failed').said!, /다른 PDF가 이미 등록/);
  assert.equal(settled(null, 'failed').state, 'unsure', 'nobody could look: not a failure'); assert.equal(settled(null, 'done').state, 'done'); assert.match(settled(null, 'done').said!, /확인하지는 못했습니다/);
});

test('IMPORT-STATE-03: after the window was closed the unfinished files are named, the registered ones are not', () => {
  const [a, b, c] = ['a', 'b', 'c'].map((letter) => letter.repeat(64)), memory = { [a]: { name: '1권.pdf', sent: { 1: 'x', 2: 'y' } }, [b]: { name: '2권.pdf', sent: {} }, [c]: { sent: null }, broken: { name: 'x' } };
  assert.deepEqual(unfinishedOf(memory, 'talk:ko', { [b]: 'talk-02--ko' }), [{ scope: 'talk:ko', sha: a, name: '1권.pdf', sent: 2 }, { scope: 'talk:ko', sha: c, name: '이름을 모르는 파일', sent: 0 }]);
  assert.deepEqual(unfinishedOf({}, 'x', {}), []);
});
