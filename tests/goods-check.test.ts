// What Studio says is missing is what the database would refuse (lib/goods/check.ts, private.goods_missing); and what the import screen reads from files.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { completeness, goodsMissing, missingWords } from '../lib/goods/check.ts';
import { cents, diaryOf, firstPages, goodsCsv, looksLikeAnswers, pageList, paperName, readGoodsCsv, scriptsIn, volumeKey, volumeOf } from '../lib/goods/import.ts';
import { diaryPreviewGroups } from '../lib/diary-previews.ts';
import type { Content, GoodsKind } from '../lib/content/content.ts';
import { fixture } from './support/database.ts';

const url = 'https://example-shop.gumroad.com/l/synthetic', page = randomUUID();
const pdf = (shared: object = {}): Content => ({ shared: { pages: 72, page_media: [page], page_numbers: ['5'], price_minor: 399, sale_url: url, sale_state: 'on_sale', sale_ok: true, original_ok: true, licence_ok: true, ...shared }, ko: {} }) as Content;
const item = (shared: object = {}, text: object = { en: { title: 'a', summary: 'b' } }): Content => ({ shared: { collection: 'talk-en', cover_media: page, ...shared }, ko: {}, ...text }) as Content;
const series = (shared: object = {}, text: object = { en: { title: 'a' } }): Content => ({ shared: { category: 'conversation', explanation: 'en', ...shared }, ko: {}, ...text }) as Content;

test('GOODS-CHECK-01: the operator’s list and the database’s refusal are the same for every case', async () => {
  const f = await fixture(), staff = await f.operator();
  await f.one(staff, `select public.studio_media_add($1, 'image', 'a.webp', 'image/webp', 1000, 1200, 1600, $2, '{"ko": "", "en": ""}')`, [page, JSON.stringify({ original: `${page}/original.webp` })]);
  for (const [kind, key, content] of [['collection', 'talk-en', series()], ['item', 'talk-en-01', item()]] as const) {
    const made = await f.one<{ id: string; revision: number }>(staff, 'select public.studio_goods_new($1, $2, $3)', [kind, key, JSON.stringify(content)]);
    await f.one(staff, 'select public.studio_content_publish($1, $2, null)', [made.id, made.revision]);
  }
  const around = { series: (key: string) => (key === 'talk-en' ? series() : null), item: (key: string) => key === 'talk-en-01' };
  const cases: [GoodsKind, string, Content][] = [
    ...[{}, { pages: 0 }, { page_media: [], page_numbers: [] }, { page_numbers: ['99'] }, { page_numbers: ['5', '6'] }, { page_numbers: ['x'] }, { original_ok: false }, { licence_ok: null }, { sale_url: 'https://example.com/l/x' }, { sale_url: null }, { price_minor: null }, { price_minor: 0 }, { sale_ok: false },
      { sale_state: 'preparing' }, { sale_state: null }, { sale_state: 'stopped', sale_url: null, price_minor: null, sale_ok: false }, { sale_state: 'ended' }].map((shared): [GoodsKind, string, Content] => ['pdf', 'talk-en-01--en', pdf(shared)]),
    ['pdf', 'nowhere--ko', pdf()], ['pdf', 'no-language', pdf()], ['pdf', '5year-dated-2027-2031--ja', pdf()],
    ['item', 'talk-en-02', item()], ['item', 'talk-en-02', item({}, { ko: { title: 'a', summary: 'b' } })], ['item', 'talk-en-02', item({ collection: 'nowhere' })], ['item', 'talk-en-02', item({ cover_media: '' })], ['item', 'talk-en-02', item({ explanation: 'ja' })],
    ['item', 'planner', item({ collection: null, category: 'planner' })], ['item', 'planner', item({ collection: null })], ...['diary-000099', 'bimoji-monthly-13', 'free-thing', '1year-undated', 'a--ko'].map((key): [GoodsKind, string, Content] => ['item', key, item()]),
    ['collection', 'x', series()], ['collection', 'x', series({ category: null })], ['collection', 'x', series({ explanation: 'ja' })], ['collection', 'x', series({ bundle1_url: url, bundle1_count: 6, bundle1_price: 1599, bundle2_url: url, bundle2_count: 1 })],
    ['category', 'x', { shared: { shelf: 'books' }, ko: { title: 'a' } }], ['category', 'x', { shared: { shelf: 'shop' }, ko: {} }]];
  for (const [kind, key, content] of cases) {
    const { rows } = await f.db.query<{ list: string[] }>('select private.goods_missing($1, $2, $3) as list', [kind, key, JSON.stringify(content)]);
    assert.deepEqual(goodsMissing(kind, key, content, around).sort(), [...rows[0].list].sort(), `${kind}/${key} ${JSON.stringify(content.shared)}`);
    for (const code of rows[0].list) assert.ok(missingWords[code], code);
  }
  // A product and its edition from one file: both or neither.
  const add = (rows: object[]) => f.one<number>(staff, 'select public.studio_goods_add($1)', [JSON.stringify(rows)]), count = async () => (await f.db.query<{ n: number }>('select count(*)::int as n from private.content_items')).rows[0].n, before = await count();
  await assert.rejects(add([{ kind: 'item', key: 'talk-en-03', content: item() }, { kind: 'item', key: 'talk-en-01', content: item() }]), /CN_GOODS_TAKEN/);
  assert.equal(await count(), before);
  assert.equal(await add([{ kind: 'item', key: 'talk-en-03', content: item() }, { kind: 'pdf', key: 'talk-en-03--en', content: pdf() }]), 2);
  await f.db.close();
});

test('GOODS-CHECK-02: a language that does not show the product is no gap', () => {
  const lines = completeness(item(), series(), [{ language: 'en', content: pdf() }]), of = (name: string) => lines.find((line) => line.name === name)?.state;
  assert.deepEqual([of('한국어 상품 소개'), of('영어 상품 소개'), of('일본어 상품 소개'), of('가격 확인'), of('내지 설명')], ['none', 'done', 'none', 'done', 'missing']);
  assert.equal(completeness(item({ collection: null }), null, []).find((line) => line.name === '일본어 상품 소개')?.state, 'missing');
});

test('GOODS-IMPORT-01: volumes, diaries, paper and first pages from what a file says of itself', () => {
  for (const [name, volume] of [['Example_Vol05_Character_R2.pdf', 5], ['Example_Vol10_Character_R2.pdf', 10], ['회화 3권.pdf'.normalize('NFD'), 3], ['12월.pdf', 12], ['第2巻.pdf', 2], ['book_7.pdf', 7], ['Bimoji_free.pdf', null], ['book_2027.pdf', null]] as const) assert.equal(volumeOf(name), volume, name);
  // Every diary there is, in the names its files have.
  for (const group of diaryPreviewGroups) for (const colour of ['sage', 'oatmeal', 'dusty_blue', 'rose_beige', 'aqua_2027']) for (const [tail, language] of [['', null], ['_EN', 'en'], ['_JA', 'ja']] as const) {
    const [length, ...rest] = group.key.split('-');
    assert.deepEqual(diaryOf(`coconenne_${length}_${rest.join('_')}_photo_${colour}${tail}.pdf`), { edition: group.key, colour, language });
  }
  assert.equal(diaryOf('coconenne_7year_undated_photo_sage.pdf'), null);
  assert.deepEqual([paperName(595.28, 841.89), paperName(600, 800), paperName(841.89, 595.28)], ['A4', '212 × 282mm', 'A4']);
  assert.deepEqual([firstPages(48), firstPages(4), firstPages(1)], [[2, 3, 4, 5, 6], [2, 3], []]);
  assert.equal(volumeKey('talk-en', 3), 'talk-en-03');
  assert.ok(['정답과 해설', '練習問題の解答', 'Answer Key'].every(looksLikeAnswers) && !looksLikeAnswers('質問に答えましょう. Answer the question.'));
  assert.deepEqual([scriptsIn('こんにちは、日本語のページです。ひらがなとカタカナがあります。').ja, scriptsIn('한국어만 있는 쪽입니다').ja], [true, false]);
});

test('GOODS-IMPORT-02: the CSV names files, amounts and pages; a wrong line is said and the others stand', () => {
  const { rows, problems } = readGoodsCsv('\ufefffile,volume,title,price,url,pages\r\nA.pdf,1,"One, two",3.99,https://example-shop.gumroad.com/l/x,"2,4-6"\r\nB.pdf,zwei,B,3.999,,\r\nA.pdf,3,,,,\r\n,,,,,\r\n');
  assert.deepEqual(rows.map((row) => [row.file, row.volume, row.title, row.price, row.pages]), [['A.pdf', 1, 'One, two', 399, [2, 4, 5, 6]], ['B.pdf', null, 'B', null, []]]);
  assert.equal(problems.length, 4);
  assert.equal(readGoodsCsv('name\nx').problems.length, 1);
  assert.deepEqual([cents('$15.99'), cents('4.5'), cents('0'), cents('4,5'), cents('-1')], [1599, 450, 0, null, null]);
  assert.deepEqual([pageList('3 4,5'), pageList('5-3'), pageList('a')], [[3, 4, 5], null, null]);
  assert.deepEqual(readGoodsCsv(goodsCsv([['a.pdf', 1, 'k-01', 'T "x"', '', '3.99', '', '2 3']])).rows[0].title, 'T "x"');
});
