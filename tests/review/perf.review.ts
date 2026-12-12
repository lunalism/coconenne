// TEST ONLY: performance measurements of bulk registration (session 47) with 55 and 300 synthetic diaries.
// Run: REVIEW_SET=perf pnpm exec playwright test -c playwright.review.config.ts perf
//
// What is measured, and how:
// - UI timings are taken inside the page: from the triggering DOM event (input `change` or `click`, captured on window)
//   to the first animation frame in which the expected DOM state exists (page.waitForFunction with rAF polling), so
//   Playwright's own polling is not counted. Resolution is about one frame (~16 ms).
// - Interaction latency: Event Timing API entries (`event`, durationThreshold 16 ms) — input delay + handlers + next paint.
// - Main-thread blocking: Long Tasks API (tasks over 50 ms) per phase; frame gaps from a rAF loop during runs.
// - Memory: performance.memory.usedJSHeapSize (Chrome only; coarse, not a leak test).
// - Requests: every browser request is classified (server action POST, RSC GET, storage PUT, other).
// - Network-dependent completion (registration through the local mock) is reported separately and is NOT an
//   estimate of production upload time: files are small synthetic PDFs and the mock answers locally.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page, type Request } from '@playwright/test';
import { colours, coverFile, csvLine, editions, header, pdfBytes, titleOf, workdir, write, type Edition } from './fixtures';
import { control, operatorPage, shotsRoot } from './support';

const PDF_KB = Number(process.env.PERF_PDF_KB ?? 256);
const SIZES = (process.env.PERF_SIZES ?? '55,300').split(',').map(Number);
const PUT_DELAY = Number(process.env.PERF_PUT_DELAY_MS ?? 150);

/** n synthetic editions: the 55-edition lineup repeated as numbered sets with unique names (TEST ONLY). */
function lineup(n: number): (Edition & { title: string })[] {
  const base = editions();
  return Array.from({ length: n }, (_, i) => {
    const e = base[i % base.length];
    const set = Math.floor(i / base.length);
    return set === 0 ? { ...e, title: titleOf(e) } : { ...e, name: `${e.name}_set${set + 1}`, folder: `set${set + 1}/${e.folder}`, title: `${titleOf(e)} (세트 ${set + 1})` };
  });
}

async function install(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as Record<string, unknown> & { __perf: { long: number[]; events: { name: string; duration: number; target: string }[] } };
    w.__perf = { long: [], events: [] };
    new PerformanceObserver((list) => { for (const e of list.getEntries()) w.__perf.long.push(e.duration); }).observe({ type: 'longtask', buffered: false });
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as PerformanceEventTiming[]) w.__perf.events.push({ name: e.name, duration: e.duration, target: (e.target as Element | null)?.textContent?.slice(0, 30) ?? '' });
    }).observe({ type: 'event', durationThreshold: 16, buffered: false } as PerformanceObserverInit);
  });
}

/** Clears the long-task and event buffers so each phase is reported on its own. */
const phaseStart = (page: Page) => page.evaluate(() => { const p = (window as unknown as { __perf: { long: number[]; events: unknown[] } }).__perf; p.long = []; p.events = []; });
const phaseStats = (page: Page) => page.evaluate(() => {
  const p = (window as unknown as { __perf: { long: number[]; events: { name: string; duration: number }[] } }).__perf;
  const interactions = p.events.filter((e) => ['click', 'pointerup', 'keydown', 'keyup', 'input', 'change', 'pointerdown'].includes(e.name));
  return { longTasks: p.long.length, longTaskMs: Math.round(p.long.reduce((a, b) => a + b, 0)), longestTaskMs: Math.round(Math.max(0, ...p.long)),
    worstInteractionMs: Math.round(Math.max(0, ...interactions.map((e) => e.duration))) };
});
const heapMb = (page: Page) => page.evaluate(() => { const m = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory; return m ? Math.round(m.usedJSHeapSize / 1048576) : null; });

/**
 * Milliseconds from the next `event` on window to the first frame where `until(arg)` is true.
 * `until` runs in the page.
 */
async function timed<A>(page: Page, event: 'change' | 'click' | 'keydown', act: () => Promise<unknown>, until: (arg: A) => boolean, arg: A, timeout = 300_000) {
  await page.evaluate((type) => {
    const w = window as unknown as { __t0: number; __t1: number };
    w.__t0 = 0; w.__t1 = 0;
    addEventListener(type, () => { if (!w.__t0) w.__t0 = performance.now(); }, { capture: true, once: true });
  }, event);
  await act();
  // An expression string is evaluated by the protocol (not by page code), so the page's CSP does not block it.
  await page.waitForFunction(`(() => { const ok = (${until.toString()})(${JSON.stringify(arg)}); if (ok && window.__t0) { window.__t1 = performance.now(); return true; } return false; })()`,
    undefined, { polling: 'raf', timeout });
  return page.evaluate(() => { const w = window as unknown as { __t0: number; __t1: number }; return Math.round(w.__t1 - w.__t0); });
}


function classify(requests: Request[]) {
  const out = { serverActions: 0, rscGets: 0, storagePuts: 0, documents: 0, other: 0 };
  for (const r of requests) {
    const h = r.headers();
    if (r.method() === 'POST' && h['next-action']) out.serverActions += 1;
    else if (r.method() === 'GET' && (h.rsc === '1' || r.url().includes('_rsc='))) out.rscGets += 1;
    else if (r.method() === 'PUT') out.storagePuts += 1;
    else if (r.resourceType() === 'document') out.documents += 1;
    else if (!/\/_next\/static\//.test(r.url())) out.other += 1;
  }
  return out;
}

test.describe.configure({ mode: 'serial' });
for (const n of SIZES) {
  test(`perf: bulk registration with ${n} synthetic diaries`, async ({ browser }, info) => {
    test.skip(process.env.REVIEW_SET !== 'perf', 'performance run only');
    test.setTimeout(1_800_000);
    await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], shop: 'reset' });
    await control({ shop: { seed: 'two', product: false } });
    const root = workdir();
    const items = lineup(n);
    const pdfs = items.map((e) => write(join(root, 'pdf', e.folder, `${e.name}.pdf`), pdfBytes(e.name, PDF_KB)));
    const covers = items.map((e) => { const first = editions().find((x) => x.colour === e.colour && x.months === e.months && x.dated === e.dated)!; return coverFile(root, first, `${e.name}.jpg`); });
    const csv = write(join(root, `TEST-ONLY-perf-${n}.csv`), `﻿${[header, ...items.map((e) => csvLine(e, { title: e.title }))].join('\r\n')}\r\n`);
    const { context, page } = await operatorPage(browser, '/studio/products/bulk');
    await page.goto('/studio/products/bulk');
    await page.getByLabel('CSV 불러오기').waitFor({ state: 'attached' });
    await install(page);
    const result: Record<string, unknown> = { n, pdfKb: PDF_KB, covers: 'diary cover previews (JPEG)', browser: browser.version(), node: process.version, putDelayMs: PUT_DELAY };
    const ui: Record<string, unknown> = {};
    const record = async (name: string, ms: number) => { ui[name] = { ms, ...(await phaseStats(page)) }; };

    // A. CSV, then all PDFs in one pick, then all covers in one pick.
    await phaseStart(page);
    await record('csvImport', await timed(page, 'change', () => page.getByLabel('CSV 불러오기').setInputFiles(csv),
      (k: number) => !!document.querySelector('[aria-label="파일 맞추기"]')?.textContent?.includes(`${k} / ${k}`), n));
    await phaseStart(page);
    await record('pickPdfs', await timed(page, 'change', () => page.getByLabel('PDF 여러 개').setInputFiles(pdfs),
      (k: number) => [...document.querySelectorAll('[role="status"]')].some((el) => el.textContent?.includes(`PDF ${k}개를 더했습니다`)), n));
    await phaseStart(page);
    await record('pickCovers', await timed(page, 'change', () => page.getByLabel('표지 이미지 여러 개').setInputFiles(covers),
      (k: number) => [...document.querySelectorAll('[role="status"]')].some((el) => el.textContent?.includes(`표지 ${k}개를 더했습니다`)), n));
    result.heapAfterFilesMb = await heapMb(page);
    await phaseStart(page);
    await record('confirmExactLinks', await timed(page, 'click', () => page.getByRole('region', { name: '파일 맞추기' }).getByRole('button', { name: /이름이 정확히 같은 연결 모두 확인/ }).click(),
      () => !!document.querySelector('[aria-label="파일 맞추기"]')?.textContent?.includes('모두 확인함'), null));

    // B. Time until the review screen is usable: every row rendered (compact) and a frame painted.
    await phaseStart(page);
    await record('openReview', await timed(page, 'click', () => page.getByRole('button', { name: '검토하기' }).click(), (k: number) => document.querySelectorAll('li[aria-label^="상품 "]').length === k, n));
    result.heapReviewMb = await heapMb(page);
    result.domNodesReview = await page.evaluate(() => document.getElementsByTagName('*').length);
    result.openEditorsByDefault = await page.evaluate(() => document.querySelectorAll('li[aria-label^="상품 "][data-open]').length);
    // Filters: a filter that hides everything, then back to all.
    await phaseStart(page);
    await record('filterToBlocked', await timed(page, 'click', () => page.getByRole('button', { name: /^저장 불가 0$/ }).click(), () => document.querySelectorAll('li[aria-label^="상품 "]').length === 0, null));
    await phaseStart(page);
    await record('filterBackToAll', await timed(page, 'click', () => page.getByRole('button', { name: new RegExp(`^전체 ${n}$`) }).click(), (k: number) => document.querySelectorAll('li[aria-label^="상품 "]').length === k, n));
    // Selection of all rows.
    await phaseStart(page);
    await record('selectAll', await timed(page, 'click', () => page.getByRole('button', { name: `전체 ${n}개 선택` }).click(),
      (k: number) => !!document.body.textContent?.includes(`선택 ${k}개`), n));
    await phaseStart(page);
    await record('clearSelection', await timed(page, 'click', () => page.getByRole('button', { name: '선택 해제' }).click(),
      () => !!document.body.textContent?.includes('선택 0개'), null));
    // Expand one row in the middle, type in its title, collapse it.
    const middle = Math.ceil(n / 2);
    const row = page.getByRole('listitem', { name: `상품 ${middle}`, exact: true });
    await row.scrollIntoViewIfNeeded();
    await phaseStart(page);
    await record('expandRow', await timed(page, 'click', () => row.getByRole('button', { name: /^(수정|문제 보기)$/ }).click(),
      (m: number) => !!document.querySelector(`li[aria-label="상품 ${m}"] input[type="text"], li[aria-label="상품 ${m}"] textarea`), middle));
    const title = row.getByLabel('제목');
    await title.focus();
    await title.evaluate((el: HTMLInputElement) => el.setSelectionRange(el.value.length, el.value.length));
    await phaseStart(page);
    const typed = ' (편집 측정)';
    const t0 = Date.now();
    await page.keyboard.type(typed, { delay: 30 });
    await expect(title).toHaveValue(new RegExp(`${typed.replace(/[()]/g, '\\$&')}$`));
    ui.typeTitle = { chars: typed.length, wallMs: Date.now() - t0, note: 'wall time includes the 30 ms delay between keys', ...(await phaseStats(page)) };
    await phaseStart(page);
    await record('collapseRow', await timed(page, 'click', () => row.getByRole('button', { name: '접기 (입력값 유지)' }).click(),
      (m: number) => !document.querySelector(`li[aria-label="상품 ${m}"][data-open]`), middle));
    result.ui = ui;

    // C. Registration: preparation (SHA-256 of every file, one at a time) is measured on its own; then the run with
    // storage answers delayed so progress rendering can be observed. Completion depends on the mock (reported apart).
    const requests: Request[] = [];
    page.on('request', (r) => requests.push(r));
    await control({ shop: { putDelayMs: PUT_DELAY } });
    await page.getByLabel(/표의 최종 값과 파일 연결을 모두 확인했습니다/).check();
    await phaseStart(page);
    const prepMs = await timed(page, 'click', () => page.getByRole('button', { name: '준비 중 상태로 저장' }).click(),
      () => !document.getElementById('prep-heading') && !!document.getElementById('run-heading'), null);
    result.preparation = { files: n * 2, totalMb: Math.round((n * PDF_KB) / 1024 + 0), ms: prepMs, ...(await phaseStats(page)), note: 'click → hashing done and run panel shown; includes opening the batch on the server' };
    // Frame gaps while the run renders progress.
    await page.evaluate(() => {
      const w = window as unknown as { __frames: { last: number; max: number; over50: number; count: number; stop: boolean } };
      w.__frames = { last: performance.now(), max: 0, over50: 0, count: 0, stop: false };
      const loop = (t: number) => { const f = w.__frames; const gap = t - f.last; f.last = t; f.count += 1; f.max = Math.max(f.max, gap); if (gap > 50) f.over50 += 1; if (!f.stop) requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    });
    await phaseStart(page);
    const runStart = Date.now();
    await page.getByRole('heading', { name: /모두 등록됨/ }).waitFor({ timeout: 1_500_000 });
    const runMs = Date.now() - runStart;
    const frames = await page.evaluate(() => { const w = window as unknown as { __frames: { max: number; over50: number; count: number; stop: boolean } }; w.__frames.stop = true; return w.__frames; });
    result.run = { mockCompletionMs: runMs, perProductMs: Math.round(runMs / n), ...(await phaseStats(page)),
      frames: { count: frames.count, maxGapMs: Math.round(frames.max), gapsOver50ms: frames.over50 }, note: `local mock, storage PUT delayed ${PUT_DELAY} ms; not a production estimate` };
    const counts = classify(requests);
    result.requests = { ...counts, perProduct: Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, Math.round((v / n) * 100) / 100])) };
    result.heapAfterRunMb = await heapMb(page);

    // Batch page load with n products (server-rendered; one request for the page).
    const batch = new URL(page.url()).searchParams.get('batch');
    if (batch) {
      const t = Date.now();
      await page.goto(`/studio/products/bulk/${batch}`);
      await page.getByRole('tab', { name: /등록 결과/ }).waitFor();
      result.batchPageLoadMs = Date.now() - t;
      result.batchPageDomNodes = await page.evaluate(() => document.getElementsByTagName('*').length);
    }
    // Studio → 상품 with the n registered products (DEC-072): server render, select every matching product, preview a
    // change for all of them (one row per product, bounded scroll box), cancel. Nothing is changed.
    {
      const t = Date.now();
      await page.goto('/studio/products?category=diary');
      await page.getByRole('group', { name: '상품 선택' }).waitFor();
      result.productListLoadMs = Date.now() - t;
      result.productListDomNodes = await page.evaluate(() => document.getElementsByTagName('*').length);
      await install(page);
      const list: Record<string, unknown> = {};
      await phaseStart(page);
      list.selectAllMatching = { ms: await timed(page, 'click', () => page.getByRole('button', { name: /^조건에 맞는 전체 \d+개 선택$/ }).click(),
        (k: number) => !!document.querySelector('[aria-label="상품 선택"] [role="status"]')?.textContent?.includes(`선택 ${k}개`), n), ...(await phaseStats(page)) };
      await phaseStart(page);
      list.previewArchiveAll = { ms: await timed(page, 'click', () => page.getByRole('button', { name: '보관으로 변경…' }).click(),
        (k: number) => document.querySelectorAll('[aria-label="적용 전 확인"] tbody tr').length === k, n), ...(await phaseStats(page)) };
      await page.getByRole('region', { name: '적용 전 확인' }).getByRole('button', { name: '취소' }).click();
      await phaseStart(page);
      list.nextPage = { ms: await timed(page, 'click', () => page.getByRole('navigation', { name: '상품 목록 페이지' }).getByRole('link', { name: '다음' }).click(),
        () => location.search.includes('page=2') && !!document.querySelector('table tbody tr'), null), ...(await phaseStats(page)) };
      result.productList = list;
    }
    // Hashing throughput for a file the size of the largest real paid PDF (22.3 MB), in this browser.
    result.sha256_22MB_ms = await page.evaluate(async () => {
      const bytes = new Uint8Array(22.3 * 1024 * 1024).fill(7);
      const t = performance.now();
      await crypto.subtle.digest('SHA-256', bytes);
      return Math.round(performance.now() - t);
    });
    void colours;
    mkdirSync(shotsRoot, { recursive: true });
    writeFileSync(join(shotsRoot, `perf-${n}.json`), `${JSON.stringify(result, null, 2)}\n`);
    console.log(JSON.stringify(result));
    await info.attach(`perf-${n}`, { body: JSON.stringify(result, null, 2), contentType: 'application/json' });
    await context.close();
  });
}
