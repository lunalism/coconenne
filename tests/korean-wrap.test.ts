// Korean wrapping on diary pages (DEC-078): which spaces must not become line breaks; text is never changed.
import assert from 'node:assert/strict';
import test from 'node:test';
import { ems, keepTogether, koSegments, MAX_EMS } from '../lib/korean-wrap.ts';
import { diaryIntro } from '../lib/diary-intros.ts';
import { diaryPreviewGroups } from '../lib/diary-previews.ts';

const glued = (text: string) => koSegments(text).filter((s) => s.glue).map((s) => s.text);

test('KOWRAP-01: every diary text round-trips unchanged; glued spans are short', () => {
  const texts = diaryPreviewGroups.flatMap((g) => {
    const intro = diaryIntro(g)!;
    return [...intro.headline, ...intro.body, intro.closing, ...intro.features.flatMap((f) => [f.title, f.text]), ...g.contents.flatMap((c) => [c.label, c.text]), ...g.pages.flatMap((p) => [p.title, p.caption])];
  });
  for (const text of texts) {
    const segments = koSegments(text);
    assert.equal(segments.map((s) => s.text).join(''), text);
    // Short enough to fit a 320 px column: never forces a line to overflow.
    for (const s of segments.filter((x) => x.glue)) assert.ok(s.text.split(' ').length <= 4 && ems(s.text) <= MAX_EMS, s.text);
  }
});

test('KOWRAP-02: owner examples and units stay together', () => {
  assert.deepEqual(glued('첫 장에 오늘의 날짜를 적으며 써 내려가면 돼요.'), ['써 내려가면']);
  assert.deepEqual(glued('고른 색상(더스티 블루)의 내지'), ['색상(더스티 블루)의']);
  assert.ok(keepTogether('로즈', '베이지') && keepTogether('아쿠아', '2027'));
  // A glued run is at most four words and MAX_EMS wide: the full date with its weekday stays whole.
  assert.deepEqual(glued('2027년 1월 1일 금요일부터 12월 31일까지'), ['2027년 1월 1일 금요일부터', '12월 31일까지']);
  assert.deepEqual(glued('1월 1일 금요일'), ['1월 1일 금요일']);
  assert.deepEqual(glued('383쪽 중 5쪽'), ['383쪽 중 5쪽']);
  assert.deepEqual(glued('열두 달이 지나면'), ['열두 달이']);
  assert.deepEqual(glued('볼 수 있어요.'), ['볼 수 있어요.']);
  assert.deepEqual(glued('기다리고 있어요.'), ['기다리고 있어요.']);
  assert.deepEqual(glued('남겨 보세요. 비워 두어도'), ['남겨 보세요.', '비워 두어도']);
  assert.deepEqual(glued('남는 페이지는 비워 둡니다.'), ['비워 둡니다.']);
});

test('KOWRAP-03: no false glue — particles, the -며 ending, numerals used as words', () => {
  assert.equal(keepTogether('페이지에서', '두'), false);
  assert.equal(keepTogether('적으며', '써'), false);
  assert.equal(keepTogether('오늘', '본'), false);
  assert.equal(keepTogether('다섯', '해'), true);
  assert.deepEqual(glued('한 페이지에서 두 해의 같은 날짜가'), ['두 해의']);
  assert.deepEqual(glued('Latin words stay as they are'), []);
});

test('KOWRAP-04: the reported break — the whole “-ㄹ 수 있다” stays together, never “볼 / 수 있습니다.”', () => {
  // Live, 1년 만년형 (더스티 블루), every desktop width ≥ 745 px: “… 페이지를 누르면 크게 볼 / 수 있습니다.”
  assert.deepEqual(glued('페이지를 누르면 크게 볼 수 있습니다.'), ['볼 수 있습니다.']);
  assert.deepEqual(glued('링크로 페이지를 오갈 수 있습니다.'), ['오갈 수 있습니다.']);
  assert.deepEqual(glued('앱에 따라 다를 수 있습니다.'), ['다를 수 있습니다.']);
  assert.deepEqual(glued('개인 용도로 인쇄할 수 있습니다.'), ['인쇄할 수 있습니다.']);
  assert.deepEqual(glued('재판매·재배포할 수 없습니다.'), ['재판매·재배포할 수 없습니다.']);
  assert.equal(keepTogether('볼', '수'), true);
  // Any ㄹ-final word before “수” is glued (also a noun such as “날 수”): at worst two short words stay together.
  assert.equal(keepTogether('날', '수'), true);
  assert.equal(keepTogether('보면', '수'), false);
});

test('KOWRAP-05: short quoted field names are one unit; long ones wrap naturally', () => {
  assert.deepEqual(glued('달마다 첫 장에 ‘이달에 남기고 싶은 것’ 칸.'), ['‘이달에 남기고 싶은 것’']);
  assert.deepEqual(glued('‘이날을 기억할 한마디’ 줄이 있어요.'), ['‘이날을 기억할 한마디’']);
  const long = '‘아주 길고 긴 이름이 들어간 필드 이름입니다’ 칸';
  assert.ok(ems(long.slice(0, long.indexOf('’') + 1)) > MAX_EMS);
  assert.deepEqual(glued(long), []);
});

test('KOWRAP-06: a short dot-joined word is one unit; a long one may still break after a dot', () => {
  assert.deepEqual(glued('아래쪽 목차·이달·이전·다음 링크로'), ['목차·이달·이전·다음']);
  assert.deepEqual(glued('날짜(년·월·일) 칸'), ['날짜(년·월·일)']);
  assert.deepEqual(glued('2027·2029·2030·2031년 칸에는'), ['2027·2029·2030·2031년']); // 12.2 em: fits
  assert.deepEqual(glued('‘2027년 1월 1일 금요일’ 쪽은'), ['‘2027년 1월 1일 금요일’']); // the 430 px caption break
});

test('KOWRAP-07: storefront separators — a line never starts with “·”; text unchanged (DEC-081)', () => {
  for (const text of ['문장 전체의 기준선을 유지하고 쉼표 · 마침표 뒤의 여백도 확인합니다.', '1월의 단어 5개를 후리가나 · 로마자 · 한국어 뜻과 함께 익히고',
    '날짜형 · 2027년 1월–12월 · 색상 5가지', 'A4 PDF라 종이에 인쇄하거나 태블릿에 펼쳐 쓸 수 있습니다.']) {
    assert.equal(koSegments(text).map((s) => s.text).join(''), text);
    // Every “ ·” is inside a kept span together with the word before it, so the break can only come after the dot.
    const spans = glued(text).join('\n');
    for (const at of [...text.matchAll(/(\S+) ·/g)]) assert.ok(spans.includes(`${at[1]} ·`), `${at[1]} · in ${text}`);
  }
  assert.deepEqual(glued('쉼표 · 마침표'), ['쉼표 ·']);
  assert.deepEqual(glued('날짜형 · 2027년 1월–12월 · 색상 5가지'), ['날짜형 ·', '2027년 1월–12월 ·', '색상 5가지']);
  assert.deepEqual(glued('태블릿에 펼쳐 쓸 수 있습니다.'), ['쓸 수 있습니다.']);
});

test('KOWRAP-08: a dash into another year is a break point: no glued run crosses it (diary card overflow at 320 px, session 60)', () => {
  const text = '날짜형 · 2027년 1월–2028년 12월 · 색상 5가지';
  const segments = koSegments(text);
  assert.equal(segments.map((segment) => segment.text).join(''), text);
  const glued = segments.filter((segment) => segment.glue).map((segment) => segment.text);
  assert.ok(glued.includes('2027년 1월–'), JSON.stringify(glued));
  assert.ok(glued.includes('2028년 12월 ·'), JSON.stringify(glued));
  for (const run of glued) assert.ok(!/–\d{4}년/.test(run), run);
  // A range within one year stays together.
  assert.ok(koSegments('2027년 1월–12월 ·').some((segment) => segment.glue && segment.text === '2027년 1월–12월 ·'));
  // Each glued run fits a two-column card at 320 px (133 px at 14.24 px ≈ 9.3 em).
  for (const run of glued) assert.ok(ems(run) <= 9.3, `${run} ${ems(run)}`);
});
