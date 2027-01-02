// Registration information for finished books: product.json and Description_XX.txt beside each PDF, by the rules Studio itself uses
// (lib/goods/book.ts). Runs on this computer alone: nothing is sent, the PDFs are only read, and nothing is written into their folders.
//   node scripts/product-info.mjs <PDF or folder>… --out <new folder> [--pdf] [--defaults series.json] [--pages 3] [--dry]
//   --pdf       put the PDF beside its information, as an APFS clone: it takes no further space. Without clones it stops and says the size.
//   --defaults  what holds for the whole series: any field of product.json, { "introduction": { "ja": "…{subtitle}…{inside}…{pages}…" }, "pageKinds": [] },
//               and what was decided for one volume: { "volumes": { "2": { "previewPages": [11, 16, 21], "why": { "11": "…" },
//               "introduction": { "ja": "…" }, "pageNotes": { "11": { "ja": "title|what one does on it" } } } } }
// Again on the same books: files that were changed by hand since are left as they are, the others stay the same to the letter.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { addressOf, answerNames, introduce, languageNames, languagesOf, kindNames, lastOffered, readCover, readerLanguage, recommend, rowsOf, seenPage, settleOn, titlesFrom } from '../lib/goods/book.ts';
import { readInfo, sortFolder } from '../lib/goods/folder.ts';
import { diaryOf, paperName, volumeOf } from '../lib/goods/import.ts';

const home = resolve(dirname(fileURLToPath(import.meta.url)), '..'), sha = (data) => createHash('sha256').update(data).digest('hex'), escape = (text) => String(text ?? '').replace(/[&<>"]/g, (one) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[one]);
const codes = ['ko', 'en', 'ja'], two = (n) => String(n).padStart(2, '0');
/** Words of a page's caption, in the language of the reader. */
const captions = { ko: { expression: '핵심 표현', dialogue: '실전 회화', handwriting: '따라 쓰기', comparison: '비교 연습', writing: '작문' }, ja: { expression: '表現', dialogue: '会話', handwriting: '書き取り練習', comparison: '比較練習', writing: '作文' }, en: { expression: 'Key expressions', dialogue: 'Dialogue', handwriting: 'Handwriting', comparison: 'Comparison', writing: 'Writing' } };

let library;
async function pdfjs() {
  if (library) return library;
  // PDF.js says that it cannot draw here. It is not asked to.
  const warn = console.warn, folder = join(home, 'public/vendor/pdfjs-6.5.438'); console.warn = () => {};
  try { library = await import(pathToFileURL(join(folder, 'pdf.min.mjs')).href); } finally { console.warn = warn; }
  library.GlobalWorkerOptions.workerSrc = pathToFileURL(join(folder, 'pdf.worker.min.mjs')).href;
  return library;
}
/** Everything a PDF says: counted, and the heading of every page. */
export async function readBook(path) {
  const data = readFileSync(path), print = sha(data), task = (await pdfjs()).getDocument({ data: new Uint8Array(data), verbosity: 0, isEvalSupported: false });
  let doc; try { doc = await task.promise; } catch (error) { await task.destroy(); throw new Error(error?.name === 'PasswordException' ? '암호가 걸린 PDF입니다' : 'PDF를 열지 못했습니다 (손상 여부 확인)'); }
  try {
    const info = (await doc.getMetadata().catch(() => null))?.info ?? {}, seen = []; let cover, paper = '';
    for (let n = 1; n <= doc.numPages; n += 1) {
      const page = await doc.getPage(n), { width, height } = page.getViewport({ scale: 1 }), rows = rowsOf((await page.getTextContent()).items, height); page.cleanup();
      if (n === 1) { cover = readCover(rows, { title: info.Title, subject: info.Subject }); paper = paperName(width, height); }
      seen.push({ ...seenPage(rows, n, seen.at(-1)), large: [...rows].filter((row) => row.top < 0.4).sort((a, b) => b.size - a.size)[0]?.text ?? '' });
    }
    return { file: basename(path).normalize('NFC'), sha256: print, bytes: data.length, pages: doc.numPages, paper, cover, seen, reader: readerLanguage(seen) };
  } finally { await task.destroy(); }
}
export const ranges = (pages) => { const out = []; for (const page of pages) { const last = out.at(-1); if (last && last[1] === page - 1) last[1] = page; else out.push([page, page]); } return out.map(([from, to]) => (from === to ? `${from}` : `${from}–${to}`)).join(', '); };

/** product.json and the introductions of one book. What is not known is not written; `missing` and `check` say so. */
export function describe(book, defaults = {}, count = 3) {
  const { introduction = {}, pageKinds, volumes = {}, ...series0 } = defaults, { cover } = book, { why = {}, introduction: mine = {}, ...own } = volumes[String(volumeOf(book.file) ?? cover.volume ?? '')] ?? {}, fixed = { ...series0, ...own }, named = languagesOf(book.file), check = [], missing = [];
  const choose = (label, sources, say = (value) => value) => { const found = settleOn(sources); if (found.others.length) check.push(`${label}이(가) 다릅니다. ${found.from}: ${say(found.value)}, ${found.others.map((one) => `${one.from}: ${say(one.value)}`).join(', ')}. ${say(found.value)}(으)로 적었습니다`); return found.value; };
  const lang = (code) => languageNames[code] ?? code, volume = choose('권 번호', [{ value: volumeOf(book.file), from: '파일 이름' }, { value: cover.volume, from: '표지' }]);
  const learning = choose('학습 언어', [{ value: fixed.learningLanguage, from: '시리즈 기본값' }, { value: named.learning, from: '파일 이름' }, { value: cover.learning, from: '표지' }], lang), explanation = choose('해설 언어', [{ value: fixed.explanationLanguage, from: '시리즈 기본값' }, { value: named.explanation, from: '파일 이름' }, { value: cover.explanation, from: '표지' }, { value: book.reader, from: '본문' }], lang);
  const series = fixed.series ?? (volume ? addressOf(book.file, volume).replace(/-\d{2}$/, '') : ''), titles = { ...titlesFrom(cover, volume), ...fixed.titles }, under = cover.subtitle, offers = (fixed.previewPages ? fixed.previewPages.filter((page) => page <= book.pages).map((page) => ({ page, why: why[page] ?? kindNames[book.seen[page - 1].kind] })) : recommend(book.seen, book.pages, count, pageKinds)), pages = offers.map((one) => one.page);
  const notes = Object.fromEntries(offers.flatMap(({ page }) => { const one = book.seen[page - 1], word = captions[explanation]?.[one.kind]; return word ? [[page, { [explanation]: `${word}|${one.large.replaceAll('|', ' ').slice(0, 200)}` }]] : []; }));
  const kept = Object.fromEntries(Object.entries(fixed).filter(([name]) => !['series', 'titles', 'learningLanguage', 'explanationLanguage', 'previewPages'].includes(name)));
  const info = { schemaVersion: 1, file: book.file, productType: 'workbook', series, volume, learningLanguage: learning, explanationLanguage: explanation, title: titles[explanation] ?? null, titles, subtitles: under ? { [under.code]: under.text } : {}, previewPages: pages, pageNotes: notes, pageCount: book.pages, paper: book.paper, ...kept };
  for (const [name, value] of Object.entries(info)) if (value === null || value === '' || value === undefined || (typeof value === 'object' && !Object.keys(value).length)) delete info[name];
  const texts = {}, words = { subtitle: under?.text ?? '', inside: cover.inside.split(/\s*[·•/]\s*/).filter(Boolean).join(explanation === 'ja' ? '、' : ', '), pages: book.pages, paper: book.paper, volume: volume ?? '', title: info.title ?? '' };
  for (const code of codes) { const said = mine[code] ?? introduction[code], text = said ? said.replace(/\{(\w+)\}/g, (whole, name) => (name in words ? words[name] : whole)) : code === explanation ? introduce(cover, { learning, explanation, pages: book.pages, paper: book.paper }) : ''; if (text && !/\{\w+\}/.test(text)) texts[code] = text; }
  for (const [name, label] of [['volume', '권 번호'], ['learningLanguage', '학습 언어'], ['explanationLanguage', '해설 언어'], ['title', '상품명'], ['category', '상품 분류'], ['previewPages', '공개 내지']]) if (!(name in info)) missing.push(label);
  if (!texts[explanation]) missing.push('소개 글');
  for (const { page } of offers) { const { answers } = book.seen[page - 1]; if (answers !== 'none' && answers !== 'mention') check.push(`${page}쪽: ${answerNames[answers]}`); }
  return { info, texts, offers, missing, check };
}

/** Which of several PDFs of one volume is the one to sell. Two that could be: none is chosen. */
export function pickOne(paths) {
  const groups = new Map(), chosen = [], left = [];
  for (const path of paths) { const name = basename(path), key = addressOf(name, volumeOf(name)) || name; groups.set(key, [...groups.get(key) ?? [], path]); }
  for (const list of groups.values()) { if (list.length === 1) { chosen.push(list[0]); continue; } const final = list.filter((path) => /(final|complete|최종|완성|完成|最終)/i.test(basename(path).normalize('NFC'))); if (final.length === 1) { chosen.push(final[0]); left.push(...list.filter((path) => path !== final[0]).map((path) => ({ path, why: '같은 권의 최종본이 따로 있음' }))); } else left.push(...list.map((path) => ({ path, why: '같은 권의 PDF가 여러 개라 고르지 않음' }))); }
  return { chosen: chosen.sort((a, b) => a.localeCompare(b, 'en', { numeric: true })), left };
}
function collect(inputs) {
  const paths = [], left = [];
  for (const input of inputs) {
    if (!existsSync(input)) throw new Error(`찾을 수 없습니다: ${input}`);
    if (statSync(input).isFile()) { paths.push(input); continue; }
    const all = readdirSync(input, { recursive: true, withFileTypes: true }).filter((one) => one.isFile()).map((one) => join(one.parentPath, one.name)), root = dirname(input);
    const found = sortFolder(all.map((path) => ({ file: path, path: relative(root, path).split(sep).join('/') }))); paths.push(...found.books.map((one) => one.file)); left.push(...found.skipped.filter(({ path }) => /\.pdf$/i.test(path)).map(({ path, why }) => ({ path, why })));
  }
  const diaries = paths.filter((path) => diaryOf(basename(path))), { chosen, left: more } = pickOne(paths.filter((path) => !diaryOf(basename(path))));
  return { chosen, left: [...left, ...more, ...diaries.map((path) => ({ path, why: '다이어리는 파일 이름만으로 등록됩니다 (정보 파일 불필요)' }))] };
}

const ledger = '.product-info.json';
/** Written only where nobody else has written since. */
function put(path, text, before, after, name) {
  after[name] = sha(text);
  if (!existsSync(path)) { writeFileSync(path, text); return 'new'; }
  const now = sha(readFileSync(path)); if (now === after[name]) return 'same';
  if (before[name] !== now) { after[name] = before[name]; return 'kept'; }
  writeFileSync(path, text); return 'changed';
}
export async function run({ inputs, out, pdf = false, defaults = {}, count = 3, dry = false, say = console.log }) {
  const target = resolve(out), { chosen, left } = collect(inputs.map((one) => resolve(one))), inside = (path) => target === path || target.startsWith(path + sep);
  for (const path of chosen) if (inside(dirname(path)) || inputs.some((one) => statSync(one).isDirectory() && inside(resolve(one)))) throw new Error('출력 폴더가 교재 폴더 안에 있습니다. 원본 폴더에는 쓰지 않습니다. 다른 폴더를 정해 주세요.');
  const results = [], before = existsSync(join(target, ledger)) ? JSON.parse(readFileSync(join(target, ledger), 'utf8')) : {}, after = { ...before }, places = new Set();
  for (const path of chosen) {
    let book; try { book = await readBook(path); } catch (error) { left.push({ path, why: error.message }); say(`✗ ${basename(path)}: ${error.message}`); continue; }
    const made = describe(book, defaults, count), place = made.info.volume ? `Vol${two(made.info.volume)}` : addressOf(book.file, null) || `Book${two(results.length + 1)}`, text = `${JSON.stringify(made.info, null, 2)}\n`, { problems, notes } = readInfo(text, 'product.json');
    if (places.has(place)) { left.push({ path, why: `${place} 폴더를 다른 PDF가 이미 씁니다. 시리즈마다 따로 실행해 주세요` }); continue; } places.add(place);
    const state = {};
    if (!dry) {
      const folder = join(target, place); mkdirSync(folder, { recursive: true }); state.json = put(join(folder, 'product.json'), text, before, after, `${place}/product.json`);
      for (const [code, words] of Object.entries(made.texts)) state[code] = put(join(folder, `Description_${code.toUpperCase()}.txt`), `${words}\n`, before, after, `${place}/Description_${code.toUpperCase()}.txt`);
      if (pdf) { const copy = join(folder, book.file); if (!existsSync(copy)) { try { if (process.platform !== 'darwin' || statSync(path).dev !== statSync(folder).dev) throw new Error('no clone'); execFileSync('/bin/cp', ['-c', path, copy]); } catch { throw new Error(`공간을 쓰지 않는 복제가 안 되는 디스크입니다. PDF를 함께 두려면 약 ${Math.round(chosen.reduce((sum, one) => sum + statSync(one).size, 0) / 1e6)}MB가 더 필요합니다. 직접 복사하거나 --pdf 없이 실행해 주세요.`); } } else if (sha(readFileSync(copy)) !== book.sha256) state.pdf = 'kept'; }
    }
    const kept = Object.entries(state).filter(([, how]) => how === 'kept').map(([name]) => ({ json: 'product.json', pdf: 'PDF' })[name] ?? `Description_${name.toUpperCase()}.txt`);
    if (kept.length) made.check.push(`직접 고친 파일이라 그대로 두었습니다: ${kept.join(', ')}`);
    made.check.push(...problems, ...notes); results.push({ path, place, book, ...made });
    say(`✓ ${place}  ${made.info.title ?? book.file}  ${book.pages}쪽  내지 ${made.info.previewPages?.join(', ') ?? '없음'}${made.missing.length ? `  비어 있음: ${made.missing.join(', ')}` : ''}${made.check.length ? `  확인 ${made.check.length}건` : ''}`);
  }
  if (!dry && results.length) { writeFileSync(join(target, ledger), `${JSON.stringify(after, null, 1)}\n`); writeFileSync(join(target, 'Registration_Report.html'), report(results, left)); }
  for (const { path, why } of left) say(`– 쓰지 않음: ${basename(path)} (${why})`);
  return { results, left };
}
function report(results, left) {
  const cell = (rows) => rows.map(([name, value]) => `<tr><th>${escape(name)}</th><td>${value}</td></tr>`).join('');
  return `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>등록 준비 결과</title><style>body{font:16px/1.65 -apple-system,sans-serif;max-width:960px;margin:32px auto;padding:0 18px;color:#232a23}section{border-top:1px solid #ccd3c8;padding:18px 0}table{border-collapse:collapse;width:100%}th{text-align:left;width:150px;font-weight:600;vertical-align:top}th,td{padding:5px 10px 5px 0;border-bottom:1px solid #e8ebe4;overflow-wrap:anywhere}.warn{background:#fdf3ec;padding:10px 14px;border-radius:8px}code{font-size:13px}</style><h1>등록 준비 결과 ${results.length}권</h1><p>가격, 판매 주소, 판매와 공개, 최종 PDF·이용 조건 확인은 여기에 없습니다. Studio에서 직접 정합니다.</p>${results.map(({ place, book, info, texts, offers, missing, check }) => `<section><h2>${escape(place)} · ${escape(info.title ?? book.file)}</h2><table>${cell([['PDF', escape(book.file)], ['시리즈 · 권', `${escape(info.series ?? '–')} · ${info.volume ?? '–'}`], ['분류', escape(info.category ?? '비어 있음')], ...codes.filter((code) => info.titles?.[code]).map((code) => [`${languageNames[code]} 상품명`, escape(info.titles[code])]), ['부제', escape(Object.values(info.subtitles ?? {}).join(' / ') || '–')], ['학습 → 해설', `${languageNames[info.learningLanguage] ?? '–'} → ${languageNames[info.explanationLanguage] ?? '–'} (PDF 판본 ${languageNames[info.explanationLanguage] ?? '–'})`], ['쪽수 · 규격', `${book.pages}쪽 · ${escape(book.paper)}`], ['파일 지문', `<code>${book.sha256}</code>`], ...Object.entries(texts).map(([code, text]) => [`${languageNames[code]} 소개`, escape(text)]), ['표지', '1쪽'], ['추천 내지', offers.map((one) => `${one.page}쪽: ${escape(one.why)} (${escape(book.seen[one.page - 1].large)})`).join('<br>') || '없음'], ['정답으로 보이는 쪽', ranges(book.seen.filter((one) => one.answers === 'answers').map((one) => one.page)) || '없음'], ['확인이 필요한 쪽', ranges(book.seen.filter((one) => one.answers === 'unsure' || one.answers === 'unread').map((one) => one.page)) || '없음'], ['내지로 권하지 않는 뒷부분', `${lastOffered(book.pages) + 1}–${book.pages}쪽`]])}</table>${missing.length || check.length ? `<div class="warn">${missing.length ? `<p>비어 있음: ${escape(missing.join(', '))}</p>` : ''}${check.map((one) => `<p>${escape(one)}</p>`).join('')}</div>` : ''}</section>`).join('')}${left.length ? `<section><h2>쓰지 않은 PDF ${left.length}개</h2><ul>${left.map((one) => `<li>${escape(basename(one.path))}: ${escape(one.why)}</li>`).join('')}</ul></section>` : ''}</html>\n`;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), take = (name) => { const at = args.indexOf(name); return at < 0 ? null : args.splice(at, 2)[1]; }, flag = (name) => { const at = args.indexOf(name); return at >= 0 && !!args.splice(at, 1); };
  const out = take('--out'), file = take('--defaults'), count = Number(take('--pages') ?? 3), pdf = flag('--pdf'), dry = flag('--dry');
  if (!args.length || (!out && !dry) || args.some((one) => one.startsWith('--')) || !(count > 0 && count <= 20)) { console.error('쓰는 방법: node scripts/product-info.mjs <PDF 또는 폴더> --out <새 폴더> [--pdf] [--defaults 시리즈.json] [--pages 3] [--dry]'); process.exit(2); }
  try { const { results } = await run({ inputs: args, out: out ?? '.', pdf, dry, count, defaults: file ? JSON.parse(readFileSync(file, 'utf8')) : {} }); process.exit(results.length ? 0 : 1); } catch (error) { console.error(error.message); process.exit(1); }
}
