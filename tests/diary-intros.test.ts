// Diary editorial introductions (DEC-077): reviewed copy for exactly the 11 inspected editions, tone limits, and every
// structural claim traceable to the inspected manifest (lib/diary-previews.ts).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { diaryIntro, diaryIntroCopy } from '../lib/diary-intros.ts';
import { contentLine, diaryPreviewGroup, diaryPreviewGroups } from '../lib/diary-previews.ts';

const all = (key: string) => {
  const intro = diaryIntro(diaryPreviewGroups.find((g) => g.key === key)!)!;
  return [...intro.headline, ...intro.body, intro.closing, ...intro.features.flatMap((f) => [f.title, f.text]), ...intro.summary].join('\n');
};

test('INTRO-01: reviewed copy for exactly the 11 editions; shape stays compact', () => {
  assert.deepEqual(Object.keys(diaryIntroCopy).sort(), diaryPreviewGroups.map((g) => g.key).sort());
  for (const group of diaryPreviewGroups) {
    const intro = diaryIntro(group)!;
    assert.ok(intro.headline.length >= 1 && intro.headline.length <= 2, group.key);
    assert.ok(intro.body.length >= 1 && intro.body.length <= 2, group.key);
    for (const p of intro.body) assert.ok(p.length <= 110, `${group.key} body paragraph ${p.length}`);
    assert.ok(intro.closing.length <= 60, `${group.key} closing`);
    assert.ok(intro.features.length >= 1 && intro.features.length <= 3, group.key);
    assert.equal(intro.summary.at(-1), '디지털 다이어리 PDF');
  }
  // Distinct per edition.
  const headlines = diaryPreviewGroups.map((g) => diaryIntro(g)!.headline.join(' '));
  assert.equal(new Set(headlines).size, 11);
  // The owner-approved 5-year dated copy, verbatim.
  const five = diaryIntroCopy['5year-dated-2027-2031'];
  assert.deepEqual(five.headline, ['오늘은 평범했지만,', '다섯 해 뒤에는 그리운 날일 테니까.']);
  assert.equal(five.closing, '매일 근사한 이야기를 쓸 필요는 없어요. 그날의 당신이 남아 있으면 충분하니까요.');
  assert.ok(five.body[1].startsWith('한 장의 사진과 몇 줄의 이야기로 오늘을 남겨보세요.'));
});

test('INTRO-02: years, formats and multi-year structure are stated only where true', () => {
  for (const group of diaryPreviewGroups) {
    const text = all(group.key);
    const years = [...text.matchAll(/20\d\d/g)].map((m) => Number(m[0]));
    if (!group.dated) assert.deepEqual(years, [], `${group.key} undated names no year`);
    else for (const y of years) assert.ok(y >= group.yearFrom! && y <= group.yearTo!, `${group.key} names ${y}`);
    const multi = group.months >= 24;
    for (const phrase of ['같은 날짜', '해의 같은', '년 차', '다섯 해', '네 해', '세 해', '두 해', '나란히']) {
      if (!multi) assert.ok(!text.includes(phrase), `${group.key} (single year) must not say “${phrase}”`);
    }
    if (multi) assert.match(text, /같은 날/);
    assert.equal(text.includes('2월 29일'), group.pages.some((p) => p.page === 65), `${group.key} leap-day claim only with the inspected leap page`);
    assert.equal(diaryIntro(group)!.summary[0].startsWith(group.dated ? '날짜형' : '만년형'), true);
  }
});

test('INTRO-03: slot parts and numbers match the inspected pages', () => {
  for (const group of diaryPreviewGroups) {
    const text = all(group.key);
    const daily = group.pages.find((p) => p.everyColour)!;
    const evidence = [...group.contents.map(contentLine), ...group.pages.flatMap((p) => [p.caption, ...p.expect])].join('\n');
    if (text.includes('이날을 기억할 한마디')) assert.ok(daily.expect.includes('이날을 기억할 한마디') || evidence.includes('이날을 기억할 한마디'), group.key);
    if (text.includes('사진 한마디')) assert.ok(evidence.includes('사진 한마디'), group.key);
    if (group.months === 60) assert.ok(!/한마디/.test(text), `${group.key}: 5-year pages have no 한마디 line`);
    for (const n of text.match(/\d+(?=장|일)/g) ?? []) assert.ok(evidence.includes(n), `${group.key}: number ${n} not in the manifest`);
    assert.ok(text.includes(group.pages.at(-1)!.title) || group.months >= 24, `${group.key} closing page title`);
  }
});

test('INTRO-04: tone limits — no urgency, testimonials, guarantees, guilt, apps or dimensions', () => {
  const banned = ['지금 바로', '마감', '한정', '품절', '할인', '후기', '리뷰', '추천', '보장', '반드시', '놓치지 마', '빠짐없이 써', '게으', '실패',
    '꾸준하지', '굿노트', 'GoodNotes', '노타빌리티', 'Notability', '아이패드', 'iPad', 'A4', 'A5', 'mm', 'cm', '인쇄 크기', '★'];
  for (const group of diaryPreviewGroups) {
    const text = all(group.key);
    for (const word of banned) assert.ok(!text.includes(word), `${group.key}: “${word}”`);
  }
});

test('INTRO-05: bound only through an exact edition match; unknown keys get none; the copy document lists every line', () => {
  assert.equal(diaryPreviewGroup({ durationMonths: 30, dated: false, yearFrom: null, yearTo: null, monthFrom: null, monthTo: null }), null);
  assert.equal(diaryIntro({ ...diaryPreviewGroups[0], key: 'unknown' }), null);
  const doc = readFileSync(new URL('../docs/DIARY_INTROS.md', import.meta.url), 'utf8');
  for (const copy of Object.values(diaryIntroCopy)) for (const line of [...copy.headline, ...copy.body, copy.closing]) assert.ok(doc.includes(line), line);
});
