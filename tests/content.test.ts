// Texts managed in Studio over the built-in ones (lib/content): nothing changes until something is published.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compare, contentKinds, mark, needsReview, parseContent, problem, problems, resolve, reviewed, sparse, type Content } from '../lib/content/content.ts';
import { bookKeys, builtInProjects, colourKeys, defaultContent, editionKeys, isBuiltIn, seriesKeys } from '../lib/content/defaults.ts';
import { fieldsOf } from '../lib/content/fields.ts';
import { portfolio } from '../lib/portfolio/copy.ts';

const keys = { home: ['main'], site: ['main'], project: Object.keys(builtInProjects), product: bookKeys, series: [...seriesKeys], edition: editionKeys, colour: [...colourKeys],
  // Registered in Studio alone: the code has no text of its own for them (tests/goods.test.ts).
  category: [], collection: [], item: [], pdf: [] };

test('CONTENT-01: every built-in text fits its field, so Studio can save it back unchanged, and saving it stores nothing', () => {
  assert.deepEqual([keys.product.length, keys.edition.length], [39, 11]);
  for (const kind of contentKinds) for (const key of keys[kind]) {
    const base = defaultContent(kind, key), fields = fieldsOf(kind);
    assert.deepEqual(problems(fields, base), [], `${kind}/${key}`);
    const kept = sparse(fields, base, base);
    assert.deepEqual([kept.shared, kept.ko, kept.en, kept.ja], [{}, {}, {}, {}], `${kind}/${key}`);
    assert.equal(isBuiltIn(kind, key), true);
    for (const part of ['shared', 'ko', 'en', 'ja'] as const) for (const name of Object.keys(base[part] ?? {})) assert.ok(fields.some((field) => field.key === name && !!field.shared === (part === 'shared')), `${kind}.${part}.${name}`);
  }
});

test('CONTENT-02: a page without published changes shows the approved copy; a change reaches one language only', () => {
  const base = defaultContent('home', 'main'), fields = fieldsOf('home');
  for (const locale of ['ko', 'en', 'ja'] as const) assert.equal(resolve(fields, base, null, locale).statement, portfolio[locale].statement);
  const own: Content = { shared: {}, ko: { statement: '새 문장' } };
  assert.equal(resolve(fields, base, own, 'ko').statement, '새 문장');
  assert.equal(resolve(fields, base, own, 'en').statement, portfolio.en.statement);
  assert.equal(resolve(fields, base, { shared: {}, ko: { statement: '' } }, 'ko').statement, portfolio.ko.statement);
});

test('CONTENT-03: a changed Korean text marks its translations until somebody has looked at them', () => {
  const base = defaultContent('home', 'main'), fields = fieldsOf('home');
  assert.equal(needsReview(fields, base, null, 'en'), false);
  const own: Content = { shared: {}, ko: { statement: '새 문장' } };
  assert.equal(needsReview(fields, base, own, 'en'), true);
  const seen = reviewed(fields, base, own, 'en');
  assert.deepEqual([needsReview(fields, base, seen, 'en'), needsReview(fields, base, seen, 'ja')], [false, true]);
  assert.equal(needsReview(fields, base, { ...seen, ko: { statement: '또 새 문장' } }, 'en'), true);
});

test('CONTENT-04: addresses, lengths and shapes are refused before they reach the database', () => {
  const field = (kind: 'home' | 'project' | 'product' | 'site', key: string) => fieldsOf(kind).find((item) => item.key === key)!;
  for (const bad of ['javascript:alert(1)', 'http://example.com', '//evil.example', 'data:text/html,x', 'https://a.b"onclick=']) assert.ok(problem(field('project', 'website_url'), bad), bad);
  for (const good of ['/books', 'https://example.com/a?b=c#d', 'mailto:hello@example.com', '']) assert.equal(problem(field('project', 'website_url'), good), null, good);
  assert.ok(problem(field('home', 'statement'), 'a'.repeat(91)));
  assert.ok(problem(field('home', 'statement'), 'a\u202eb'));
  assert.ok(problem(field('home', 'sections'), ['projects', 'admin']));
  assert.ok(problem(field('product', 'features'), ['no separator']));
  assert.ok(problem(field('project', 'cover_media'), '../secret'));
  assert.equal(parseContent(fieldsOf('home'), []), null);
  assert.deepEqual(parseContent(fieldsOf('home'), { shared: { admin: true }, ko: { statement: 'a', nope: 'b' } }), { shared: {}, ko: { statement: 'a' }, en: {}, ja: {}, checked: {} });
});

test('CONTENT-05: comparing two versions names the field and the language; a mark follows the text', () => {
  const changes = compare(fieldsOf('home'), { shared: {}, ko: { statement: 'a' } }, { shared: {}, ko: { statement: 'b' }, en: {} });
  assert.deepEqual(changes.map((item) => [item.part, item.field.key, item.before, item.after]), [['ko', 'statement', 'a', 'b']]);
  assert.notEqual(mark(['a']), mark(['b']));
  assert.equal(mark(['a']), mark(['a']));
});
