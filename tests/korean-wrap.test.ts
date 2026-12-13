// Korean wrapping on diary pages (DEC-078): which spaces must not become line breaks; text is never changed.
import assert from 'node:assert/strict';
import test from 'node:test';
import { keepTogether, koSegments } from '../lib/korean-wrap.ts';
import { diaryIntro } from '../lib/diary-intros.ts';
import { diaryPreviewGroups } from '../lib/diary-previews.ts';

const glued = (text: string) => koSegments(text).filter((s) => s.glue).map((s) => s.text);

test('KOWRAP-01: every diary text round-trips unchanged; glued spans are short', () => {
  const texts = diaryPreviewGroups.flatMap((g) => {
    const intro = diaryIntro(g)!;
    return [...intro.headline, ...intro.body, intro.closing, ...intro.features.flatMap((f) => [f.title, f.text]), ...g.contents, ...g.pages.flatMap((p) => [p.title, p.caption])];
  });
  for (const text of texts) {
    const segments = koSegments(text);
    assert.equal(segments.map((s) => s.text).join(''), text);
    for (const s of segments.filter((x) => x.glue)) assert.ok(s.text.split(' ').length <= 3 && s.text.length <= 24, s.text);
  }
});

test('KOWRAP-02: owner examples and units stay together', () => {
  assert.deepEqual(glued('첫 장에 오늘의 날짜를 적으며 써 내려가면 돼요.'), ['써 내려가면']);
  assert.deepEqual(glued('고른 색상(더스티 블루)의 내지'), ['색상(더스티 블루)의']);
  assert.ok(keepTogether('로즈', '베이지') && keepTogether('아쿠아', '2027'));
  // A glued run is at most three words: the date stays whole; the weekday may start the next line.
  assert.deepEqual(glued('2027년 1월 1일 금요일부터 12월 31일까지'), ['2027년 1월 1일', '12월 31일까지']);
  assert.deepEqual(glued('1월 1일 금요일'), ['1월 1일 금요일']);
  assert.deepEqual(glued('383쪽 중 5쪽'), ['383쪽 중 5쪽']);
  assert.deepEqual(glued('열두 달이 지나면'), ['열두 달이']);
  assert.deepEqual(glued('볼 수 있어요.'), ['수 있어요.']);
  assert.deepEqual(glued('기다리고 있어요.'), ['기다리고 있어요.']);
  assert.deepEqual(glued('남겨 보세요. 비워 두어도'), ['남겨 보세요.', '비워 두어도']);
});

test('KOWRAP-03: no false glue — particles, the -며 ending, numerals used as words', () => {
  assert.equal(keepTogether('페이지에서', '두'), false);
  assert.equal(keepTogether('적으며', '써'), false);
  assert.equal(keepTogether('오늘', '본'), false);
  assert.equal(keepTogether('다섯', '해'), true);
  assert.deepEqual(glued('한 페이지에서 두 해의 같은 날짜가'), ['두 해의']);
  assert.deepEqual(glued('Latin words stay as they are'), []);
});
