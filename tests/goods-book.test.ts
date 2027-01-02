// What a book says about itself, and what a draft takes over from it. Every name, cover and page here is invented.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addressOf, answersOn, introduce, kindOf, languagesOf, lastOffered, nameWords, readCover, readerLanguage, recommend, rowsOf, seenEnough, seenPage, titlesFrom, type Row, type Seen } from '../lib/goods/book.ts';
import { answer, clash, fromBook, fromNames, suggest, type Found } from '../lib/goods/fill.ts';
import { blankInfo, readInfo, sortFolder, type Info } from '../lib/goods/folder.ts';
import { contentsOf, fieldOf, heldEntry, newEntry, otherFile, write, wrongs, type Entry } from '../lib/goods/register.ts';

const rows = (...lines: (string | [string, number, number?])[]): Row[] => lines.map((line, n) => (typeof line === 'string' ? { text: line, size: 10, top: 0.05 + n * 0.05 } : { text: line[0], size: line[1], top: line[2] ?? 0.05 + n * 0.05 }));
const body = '이 문장은 시험을 위해 꾸며 낸 본문입니다 여러 글자가 있습니다';

test('BOOK-01: the language that is learnt is not the one it is explained in', () => {
  const say = (name: string) => { const { learning, explanation } = languagesOf(name); return `${learning}/${explanation}`; };
  for (const [name, want] of [['Kitchen_Korean_JA_Vol01_Final.pdf', 'ko/ja'], ['Kitchen_Korean_EN.pdf', 'ko/en'], ['Kitchen_Japanese_KO_Vol2.pdf', 'ja/ko'], ['kitchen korean jpn.pdf', 'ko/ja'], ['KITCHEN-KOREAN-ENG.pdf', 'ko/en'], ['Kitchen.Korean.JP.pdf', 'ko/ja'], ['Kitchen_Japanese_KOR.pdf', 'ja/ko'], ['Kitchen_Japanese_KR.pdf', 'ja/ko'], ['Korean_Vol05_English.pdf', 'ko/en'], ['KitchenKoreanJA.pdf', 'ko/ja'],
    ['요리 한국어 일본어 해설 1권.pdf', 'ko/ja'], ['요리 한국어 일본어 해설 1권.pdf'.normalize('NFD'), 'ko/ja'], ['料理韓国語_日本語版_第2巻.pdf', 'ko/ja'], ['일본인을 위한 요리 한국어.pdf', 'ko/ja'], ['Kitchen Korean (English edition).pdf', 'ko/en'],
    // Korean in a name alone decides nothing about the edition; two codes and no language leave both open.
    ['Kitchen_Korean_Vol01.pdf', 'ko/null'], ['요리 한국어 1권.pdf', 'ko/null'], ['Kitchen_Vol01.pdf', 'null/null'], ['Kitchen_KO_JA_EN.pdf', 'null/null'], ['Kitchen_JA.pdf', 'null/ja'], ['Jakarta_Encounter.pdf', 'null/null']] as const) assert.equal(say(name), want, name);
});
test('BOOK-02: an address without the words of the workshop; years, names and a “Complete” that begins a title stay', () => {
  for (const [name, volume, want] of [['COCONENNE_Kitchen_Korean_JA_Vol01_Final.pdf', 1, 'kitchen-korean-ja-01'], ['Kitchen_Korean_JPN_vol 3_print_20270102.pdf', 3, 'kitchen-korean-ja-03'], ['Kitchen_Korean_EN_Vol02_Expanded_Revised_R2.pdf', 2, 'kitchen-korean-en-02'], ['Complete_Korean_Grammar_ENG_Vol01_Complete.pdf', 1, 'complete-korean-grammar-en-01'], ['Yearbook_2027_Draft.pdf', null, 'yearbook-2027'], ['Lost.pdf', null, 'lost'], ['Kitchen_v1.2_인쇄용.pdf', null, 'kitchen'], ['요리 한국어 1권 최종.pdf', 1, 'korean-01'], ['그림책.pdf', null, '']] as const) assert.equal(addressOf(name, volume), want, name);
  assert.ok(addressOf(`${'Long_Name_'.repeat(20)}Vol12_Final.pdf`, 12).length <= 56); assert.match(addressOf(`${'Long_Name_'.repeat(20)}Vol12_Final.pdf`, 12), /-12$/);
  assert.equal(nameWords('Sample_Kitchen_Vol02_Final.pdf').join(' '), 'Sample Kitchen');
});
test('BOOK-03: lines are put together from the pieces of a page', () => {
  const piece = (str: string, x: number, y: number, size = 10) => ({ str, transform: [size, 0, 0, size, x, y] });
  assert.deepEqual(rowsOf([piece('둘', 80, 800), piece('하나', 40, 800), piece(' ', 1, 1), piece('아래', 40, 100, 20)], 1000).map(({ text, size, top }) => [text, size, top]), [['하나 둘', 10, 0.2], ['아래', 20, 0.9]]);
});
test('BOOK-04: pages that are headed as answers are answers; a page that only speaks of them is not', () => {
  const on = (...lines: Parameters<typeof rows>) => answersOn(rows(...lines), 30);
  for (const head of ['정답', '정답 및 해설', '모범 답안', '해답', '정답 예시', '解答', '解答・解説 01', '解答例', '模範解答', '正解', '答え合わせ', 'Answer Key', 'Answer Key 2', 'Answers 01', 'Model Answers', 'Solutions', 'Final Test Answers 01', '오류 교정 · 작문 답안']) assert.equal(on([head, 16], body, body), 'answers', head);
  assert.equal(on(['総合演習', 10], ['最終テスト · 解答例', 10], ['01–05', 21], body), 'answers', 'a small line at the top');
  assert.equal(on('01 표현', body, ['ANSWER KEY', 10, 0.6], body), 'answers', 'on a line of its own, further down');
  assert.equal(on('01 표현', body, '解答例 가', '解答例 나', '解答例 다'), 'answers', 'again and again');
  assert.equal(on('정리', '1 ②  2 ③  3 ①  4 ④  5 ②', body), 'answers', 'solutions in a row, without the word');
  // Mentions, as on real pages: a legend in the instructions, and where the answers are.
  assert.equal(answersOn(rows(['この本の使い方', 21], body, '青 ： 表現 緑 ： 解答例 オレンジ ： 訂正'), 2), 'mention');
  assert.equal(on(['誤用訂正', 10], ['自然な文に直そう', 21], 'オレンジの文は誤りです 。 解答は巻末 。', body), 'mention');
  assert.equal(on(['Sentence Writing', 14], 'Write a sentence of your own. Answers are examples.', body), 'mention'); assert.equal(answersOn(rows(['Contents', 14], 'Answer Key 70', 'Answers 72', 'Answers 74', body), 3), 'mention');
  for (const plain of ['質問に答えましょう 。', 'Answer the question.', 'They answered the phone.', '面接の回答を考えよう', '정답게 이야기를 나눠요']) assert.notEqual(on(['표현 01', 16], plain, body), 'answers', plain);
  assert.equal(on(['표현 01', 16], body), 'none');
  // What cannot be read, or cannot be decided, is never called safe.
  assert.equal(answersOn([], 5), 'unread'); assert.equal(on(['12 / 40', 8]), 'unread'); assert.equal(on(['특집', 16], '이 쪽에 정답 하나가 있다', body), 'unsure');
  const first = seenPage(rows(['정답', 16], body), 90), next = seenPage(rows('3 가나다라마바사', body), 91, first); assert.equal(next.answers, 'unsure', 'answers that go on over the page');
});
const book = (...heads: string[]): Seen[] => { const out: Seen[] = []; for (const [n, head] of heads.entries()) out.push(seenPage(head ? rows([head, 16], body, body) : [], n + 1, out.at(-1))); return out; };
test('BOOK-05: different ways of learning are offered; cover, contents, instructions, index and answers are not', () => {
  const pages = book('표지', '이 교재의 사용 방법', '목차', '표현 01', '표현 02', '상황 회화 01', '문형 비교', '응용 작문', '반복 필기', '표현 03', '색인', '판권', '정답 예시', '정답 예시', '정답 예시');
  assert.deepEqual(pages.map((one) => one.kind).slice(0, 12), ['cover', 'guide', 'contents', 'expression', 'expression', 'dialogue', 'comparison', 'writing', 'handwriting', 'expression', 'index', 'notice']);
  assert.deepEqual(recommend(pages, pages.length), [{ page: 4, why: '핵심 표현' }, { page: 6, why: '실전 회화' }, { page: 9, why: '필기 연습' }]);
  assert.deepEqual(recommend(pages, pages.length, 2).map((one) => one.page), [4, 6]); assert.deepEqual(recommend(pages, pages.length, 3, ['writing', 'comparison']).map((one) => one.page), [7, 8], 'a series may ask for other kinds');
  assert.ok(seenEnough(pages) && !seenEnough(pages.slice(0, 7))); assert.deepEqual(recommend(book('표지', '', '', '', ''), 5), [], 'pictures alone say nothing');
  assert.deepEqual(recommend(book('표지', '글', '글', '글', '표현 01'), 5), [], 'nothing from the last part'); assert.equal(lastOffered(5), 4);
  for (const [head, kind] of [['会話 01', 'dialogue'], ['表現 001', 'expression'], ['反復筆記', 'handwriting'], ['目次', 'contents'], ['Dialogue 05', 'dialogue'], ['Pattern 27', 'expression'], ['Handwriting 01', 'handwriting'], ['How to use this book', 'guide'], ['Error Correction 02', 'correction'], ['References', 'notice']] as const) assert.equal(kindOf(rows([head, 14], body), 20), kind, head);
});
const printed = rows(['SAMPLE · Vol. 03', 11, 0.06], ['日本人のための', 15, 0.12], ['料理韓国語 練習表', 29, 0.18], ['요리 한국어 연습표', 23, 0.22], ['注文・接客', 17, 0.26], ['表現40 · 会話12 · 練習10', 12, 0.92], ['架空の見本', 9, 0.95]), cover = readCover(printed);
test('BOOK-06: names from the cover, in the languages it is printed in and no other', () => {
  assert.deepEqual(cover, { titles: { ja: '料理韓国語 練習表', ko: '요리 한국어 연습표' }, subtitle: { code: 'ja', text: '注文・接客' }, volume: 3, learning: 'ko', explanation: 'ja', inside: '表現40 · 会話12 · 練習10' });
  assert.deepEqual(titlesFrom(cover, 3), { ko: '요리 한국어 연습표 3권', ja: '料理韓国語 練習表 Vol.03｜注文・接客' });
  const said = introduce(cover, { learning: 'ko', explanation: 'ja', pages: 120, paper: 'A4' }); assert.match(said, /^「注文・接客」.*韓国語教材.*120ページ.*表現40、会話12、練習10/); assert.equal(introduce(cover, { learning: 'ko', explanation: 'en', pages: 120, paper: 'A4' }), '', 'nothing is translated');
  assert.deepEqual(readCover(rows(['Anything large', 40], ['and more', 20])).titles, {}, 'large print alone proves nothing'); assert.deepEqual(readCover(rows(['Anything large', 40]), { title: 'Anything large' }).titles, { en: 'Anything large' });
  assert.equal(readerLanguage(book('표지', '표현 01', '회화 01', '비교', '작문')), 'ko'); assert.equal(readerLanguage(book('표지', '표현 01', '会話', '비교', '作文')), null);
});
const found: Found = { cover, reader: 'ja', pages: 120, paper: 'A4' }, none = { learning: null, explanation: null };
const start = (name: string, info: Info | null = null, mine: Parameters<typeof fromNames>[1]['mine'] = null, texts = {}) => fromNames(newEntry('r', { file: name, language: '' }), { name, info, mine, texts, spoken: languagesOf(name), categories: [{ value: 'talk', label: '회화 교재' }] });
const word = (entry: Entry, id: string, code: 'ko' | 'en' | 'ja' = 'ko') => entry.item!.content[code]?.[id] ?? null;

test('FILL-01: a PDF alone gives names, number, languages, introduction and address; the sale stays empty', () => {
  const first = start('COCONENNE_Kitchen_Korean_JA_Vol03_Final.pdf'), { entry, asks, warn } = fromBook(first.entry, { info: null, mine: null, found, asks: first.asks });
  assert.deepEqual([entry.key, entry.language, entry.item!.content.shared.learning, entry.item!.content.shared.explanation, entry.item!.content.shared.volume], ['kitchen-korean-ja-03', 'ja', 'ko', 'ja', 3]);
  assert.deepEqual([word(entry, 'title', 'ja'), word(entry, 'title'), word(entry, 'title', 'en')], ['料理韓国語 練習表 Vol.03｜注文・接客', '요리 한국어 연습표 3권', null]); assert.equal(word(entry, 'subtitle', 'ja'), null, 'the name says it already'); assert.match(String(word(entry, 'summary', 'ja')), /注文・接客/);
  assert.deepEqual([asks, warn], [[], []]); assert.deepEqual(entry.own, {}, 'nothing of it counts as written by the operator');
  for (const name of ['price_minor', 'sale_url', 'original_ok', 'licence_ok', 'sale_ok']) assert.ok(!entry.pdf.content.shared[name], name); assert.equal(entry.pdf.content.shared.sale_state, 'preparing');
});
test('FILL-02: a language nobody tells is asked for and never taken for Korean', () => {
  const first = start('Kitchen_Vol01.pdf'), { entry, asks } = fromBook(first.entry, { info: null, mine: null, found: { ...found, cover: readCover([]), reader: null } });
  assert.equal(entry.language, ''); assert.deepEqual(asks.map((one) => [one.id, one.choices.length]), [['language', 3]]); assert.ok(wrongs(entry).some((one) => one.id === 'row.language'));
  // The name of the file waits in the first language until the language is known; then it moves, and the other is empty again.
  assert.equal(word(entry, 'title'), 'Kitchen'); const moved = answer(entry, asks[0], 'en', null); assert.deepEqual([word(moved, 'title'), word(moved, 'title', 'en')], [null, 'Kitchen']); const mine = answer(write(entry, fieldOf('item.title'), '내 이름', 'ko'), asks[0], 'en', null); assert.equal(word(mine, 'title'), '내 이름');
  const read = fromBook(start('Kitchen_Vol03.pdf').entry, { info: null, mine: null, found: { ...found, cover: { ...cover, titles: { ja: '料理韓国語 練習表' } } } }).entry; assert.deepEqual([read.language, word(read, 'title'), word(read, 'title', 'ja')], ['ja', null, '料理韓国語 練習表 Vol.03｜注文・接客']);
  const said = answer(entry, asks[0], 'en', null); assert.deepEqual([said.language, said.item!.content.shared.explanation], ['en', 'en']); assert.ok(!wrongs(said).some((one) => one.id === 'row.language'));
});
test('FILL-03: the information file before the series, the series before the file name, and a difference is shown with both values', () => {
  const info: Info = { ...blankInfo, explanation: 'ja', volume: 2, titles: { ja: '料理韓国語' } }, mine = { key: 'kitchen', name: '요리', explanation: 'en' as const, titles: { en: 'Kitchen' }, content: { shared: { learning: 'ko' } } };
  const by = start('Kitchen_Korean_EN_Vol05.pdf', info, mine); assert.equal(by.entry.language, 'ja'); assert.equal(by.entry.item!.content.shared.explanation, 'ja'); assert.equal(by.entry.key, 'kitchen-02');
  assert.deepEqual(by.asks.map((one) => one.id), ['language', 'volume']); assert.match(by.asks[0].text, /등록 정보: 일본어.*시리즈: 영어/); assert.deepEqual(by.asks[0].choices.map((one) => one.value), ['ja', 'en']); assert.match(by.asks[1].text, /2권.*5권/);
  const other = answer(by.entry, by.asks[0], 'en', mine); assert.deepEqual([other.language, other.item!.content.shared.explanation], ['en', null], 'then the series decides again');
  const plain = start('Kitchen_Korean_JA_Vol05.pdf', null, mine); assert.equal(plain.entry.language, 'en'); assert.equal(plain.asks[0].id, 'language');
  const wrong = fromBook(start('Kitchen_Korean_EN_Vol03.pdf').entry, { info: null, mine: null, found }); assert.equal(wrong.entry.language, 'en'); assert.match(wrong.asks[0].text, /본문은 일본어/);
  const number = fromBook(start('Kitchen_Korean_JA_Vol04.pdf').entry, { info: null, mine: null, found }).asks.find((one) => one.id === 'volume')!; assert.match(number.text, /표지에는 3권/);
  const renamed = answer(fromBook(start('Kitchen_Korean_JA_Vol04.pdf').entry, { info: null, mine: null, found }).entry, number, '3', null); assert.deepEqual([renamed.key, word(renamed, 'title'), word(renamed, 'title', 'ja')], ['kitchen-korean-ja-03', '요리 한국어 연습표 3권', '料理韓国語 練習表 Vol.03｜注文・接客']);
});
test('FILL-04: what the operator wrote, and what is stored, is never taken over', () => {
  let entry = start('Kitchen_Korean_JA_Vol03.pdf').entry; for (const [id, text, code] of [['item.title', '내가 쓴 이름', 'ja'], ['row.key', 'my-own', 'ko'], ['item.learning', 'en', 'ko']] as const) entry = write(entry, fieldOf(id), text, code);
  const after = fromBook(entry, { info: null, mine: null, found }).entry; assert.deepEqual([word(after, 'title', 'ja'), after.key, after.item!.content.shared.learning], ['내가 쓴 이름', 'my-own', 'en']);
  const empty = write(after, fieldOf('item.title'), '', 'ko'); assert.equal(word(suggest(empty, 'item.title', '다시', 'PDF', 'ko'), 'title'), null, 'also when it was emptied by hand');
  const content = { shared: { category: 'talk' }, ko: { title: '저장된 이름' }, en: {}, ja: {} }, held = (kind: 'item' | 'pdf') => ({ kind, key: kind, content: kind === 'item' ? content : { shared: { source_sha256: 'a' }, ko: {}, en: {}, ja: {} }, draft: null, planned: false, live: true, shown: 'shown' });
  const stored = heldEntry('s', held('item'), held('pdf'), 'stored-one', 'ko'), same = fromBook(stored, { info: null, mine: null, found }); assert.deepEqual(same.entry, stored); assert.deepEqual(same.asks, []);
});
test('FILL-05: an information file fills its fields, and nothing in it sells, prices or publishes', () => {
  const text = JSON.stringify({ schemaVersion: 1, file: 'K.pdf', productType: 'workbook', series: 'kitchen-korean-ja', volume: 1, category: '회화 교재', slug: 'kitchen-ja-1', learningLanguage: 'ko', explanationLanguage: 'ja', titles: { ja: '料理韓国語 第1巻' }, subtitles: { ja: '注文' }, searchTitles: { ja: '料理の韓国語' }, searchDescriptions: { ja: '見本です' }, learners: { ja: ['料理が好きな人'] }, features: { ja: ['例文|40個'] }, pageNotes: { 4: { ja: '表現|注文の言い方' } }, previewPages: [4, 6], pageCount: 99, paper: 'B5', revision: '2판', price: 3.99, saleUrl: 'https://example-shop.gumroad.com/l/x', published: true, status: 'on_sale', licenceOk: true, free: true, tags: ['a'] });
  const { infos: [info], problems, notes } = readInfo(text, 'product.json'); assert.deepEqual(problems, []); assert.equal(notes.length, 2); assert.match(notes[0], /price, saleUrl, published, status, licenceOk, free/); assert.match(notes[1], /tags/);
  const first = start('K_Vol01.pdf', info, null, { ja: '紹介です' }), { entry, warn } = fromBook(first.entry, { info, mine: null, found: { ...found, cover: readCover([]) } });
  assert.deepEqual([entry.key, entry.item!.content.shared.category, word(entry, 'title', 'ja'), word(entry, 'subtitle', 'ja'), word(entry, 'summary', 'ja'), word(entry, 'meta_title', 'ja')], ['kitchen-ja-1', 'talk', '料理韓国語 第1巻', '注文', '紹介です', '料理の韓国語']); assert.deepEqual([entry.item!.content.ja?.learners, entry.item!.content.ja?.features], [['料理が好きな人'], ['例文|40個']]);
  assert.equal(warn.length, 2); assert.match(warn.join(), /99쪽인데 파일은 120쪽/);
  const { item, pdf } = contentsOf(entry, () => null); for (const name of ['price_minor', 'sale_url', 'original_ok', 'licence_ok', 'sale_ok', 'free']) assert.ok(!pdf.shared[name] && !item!.shared[name], name); assert.equal(pdf.shared.sale_state, 'preparing');
  // Wrong parts are named one by one, and the rest stands.
  const bad = readInfo('{"titles":{"ja":3,"fr":"x","ko":"이름"},"pageNotes":{"a":{}},"slug":"Not OK","productType":"car","learners":{"ja":"x"}}', 'p.json'); assert.equal(bad.infos[0].titles.ko, '이름'); assert.deepEqual(bad.problems.map((line) => /: (\S+)/.exec(line)![1]).sort(), ['learners.ja', 'pageNotes.a', 'productType', 'slug', 'titles.fr', 'titles.ja']); assert.equal(readInfo('[[1]]', 'p.json').infos.length, 0);
});
test('FILL-06: an address that is taken is said, and another one offered', () => {
  const entry = start('Kitchen_Korean_JA_Vol03.pdf').entry, twin = { ...entry, id: 'other', file: 'Kitchen_Korean_JA_Vol03_Print.pdf' }, kept = new Set(['kitchen-korean-ja-03', 'kitchen-korean-ja-03-2']);
  assert.deepEqual(clash(entry, new Set(), new Set(), [entry]).asks, []); const [ask] = clash(entry, kept, new Set(['kitchen-korean-ja-03--ja']), [entry]).asks; assert.match(ask.text, /개정판이면 교체/); assert.equal(ask.choices[0].value, 'kitchen-korean-ja-03-3'); assert.equal(answer(entry, ask, ask.choices[0].value, null).key, 'kitchen-korean-ja-03-3');
  assert.match(clash(entry, new Set(), new Set(), [entry, twin]).asks[0].text, /Vol03_Print\.pdf’과\(와\) 주소 이름이 같습니다/);
});
test('FILL-07: a folder in the order of its volumes; workshop folders inside it are left alone', () => {
  const file = (path: string) => ({ file: path, path }), set = sortFolder([10, 2, 1].map((n) => file(`Set/Vol${n}/K_Vol${n}.pdf`)).concat(file('Set/QA/Check.pdf'), file('Set/Production/Old.pdf'), file('Set/Registration_Report.html')));
  assert.deepEqual(set.books.map((one) => one.path), ['Set/Vol1/K_Vol1.pdf', 'Set/Vol2/K_Vol2.pdf', 'Set/Vol10/K_Vol10.pdf']); assert.equal(set.skipped.length, 3); assert.equal(sortFolder([file('QA/One.pdf')]).books.length, 1, 'the folder that was chosen itself');
});
test('FILL-08: another file is another book: what only the old one said goes, pages are chosen anew', () => {
  const entry = fromBook(start('Kitchen_Korean_JA_Vol03.pdf').entry, { info: null, mine: null, found }).entry, one = otherFile(entry, { name: 'a.pdf', sha: 'a', pages: 9, paper: 'A4' }, [4]).entry; assert.deepEqual(otherFile(one, { name: 'b.pdf', sha: 'b', pages: 9, paper: 'A4' }, [5]).entry.pages.map((row) => row.page), [5]);
});
