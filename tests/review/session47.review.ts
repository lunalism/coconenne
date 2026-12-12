// TEST ONLY: visual review captures for session 47 (REVIEW_SET=session-47, the default).
// Fixture A: realistic 55 diaries (real diary cover previews, approved prices). Fixture B: stress and failure cases.
// Everything runs against the local Supabase mock; nothing reaches production.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { colourName, coverFile, coverSource, csvLine, editions, header, pdfBytes, titleOf, workdir, write, type Edition } from './fixtures';
import { control, mockState, noOverflow, operatorPage, shot, shotsRoot } from './support';

const notes: string[] = [];
const note = (text: string) => { notes.push(text); };
const at360 = async (page: Page, name: string, full = true) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await noOverflow(page);
  await shot(page, name, { full });
  await page.setViewportSize({ width: 1440, height: 900 });
};
const top = (page: Page, selector: string) => page.locator(selector).first().scrollIntoViewIfNeeded();

test('session 47 review captures', async ({ browser }) => {
  test.skip(['baseline', 'wip'].includes(process.env.REVIEW_SET ?? ''), 'session captures only');
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], shop: 'reset' });
  await control({ shop: { seed: 'two', product: false } });
  note(`cover previews: ${coverSource()}`);
  const root = workdir();
  const all = editions();
  const pdfs = all.map((e, i) => write(join(root, 'A', e.folder, `${e.name}.pdf`), pdfBytes(e.name, 300 + (i % 9) * 140)));
  const covers = all.map((e) => coverFile(join(root, 'A'), e));
  const csvA = write(join(root, 'A', 'TEST-ONLY-diary-fixture-A.csv'), `﻿${[header, ...all.map((e) => csvLine(e))].join('\r\n')}\r\n`);
  const { context, page } = await operatorPage(browser, '/studio/products/bulk');

  // ---------------------------------------------------------------- Fixture A: file preparation (desktop + 360)
  await page.goto('/studio/products/bulk');
  await shot(page, '01-A-files-empty');
  await at360(page, '01-A-files-empty-360', false);
  await page.getByLabel('CSV 불러오기').setInputFiles(csvA);
  // Folder by folder, as the owner picks them.
  const folders = [...new Set(all.map((e) => e.folder))];
  for (const folder of folders) await page.getByLabel('PDF 여러 개').setInputFiles(pdfs.filter((_, i) => all[i].folder === folder));
  await page.getByLabel('표지 이미지 여러 개').setInputFiles(covers);
  await expect(page.getByRole('status').filter({ hasText: '표지 55개를 더했습니다' })).toBeVisible();
  await shot(page, '02-A-files-prepared', { full: true });
  await at360(page, '02-A-files-prepared-360');
  await page.getByText('선택한 파일 보기·빼기').click();
  await page.getByRole('list', { name: '선택한 PDF' }).waitFor();
  await top(page, 'summary:has-text("선택한 파일 보기·빼기")');
  await shot(page, '03-A-selected-files');
  await page.getByRole('button', { name: /^표지 55$/ }).click();
  await page.getByLabel('표지 파일 이름 검색').fill('5year');
  await shot(page, '03-A-selected-files-search');
  await at360(page, '03-A-selected-files-search-360', false);
  await page.getByRole('region', { name: '파일 맞추기' }).getByRole('button', { name: /이름이 정확히 같은 연결 모두 확인/ }).click();

  // ---------------------------------------------------------------- Fixture A: review (collapsed, one expanded)
  await page.getByRole('button', { name: '검토하기' }).click();
  await expect(page.getByRole('listitem', { name: /^상품 \d+$/ })).toHaveCount(55);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, '04-A-review-55-collapsed', { full: true });
  await at360(page, '04-A-review-55-collapsed-360', false);
  const row7 = page.getByRole('listitem', { name: '상품 7', exact: true });
  await row7.getByRole('button', { name: '수정' }).click();
  await row7.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, -120));
  await shot(page, '05-A-review-one-expanded');
  await expect(row7.getByRole('button', { name: '접기', exact: true })).toBeFocused(); // focus stays on the toggle
  await row7.getByRole('button', { name: '접기', exact: true }).click();
  // Selection scope: filter to one group, select visible, then show scope wording.
  await page.getByRole('button', { name: /^전체 55개 선택$/ }).click();
  await page.getByRole('button', { name: /^가격 없음/ }).click();
  await top(page, '[aria-label="선택과 가격"]');
  await shot(page, '06-A-review-selection-scope');
  await page.getByRole('button', { name: /^전체 55/ }).first().click();
  await page.getByRole('button', { name: '선택 해제' }).click();

  // ---------------------------------------------------------------- Fixture A: run (active), full success
  await page.getByLabel(/표의 최종 값과 파일 연결을 모두 확인했습니다/).check();
  await control({ shop: { putDelayMs: 450 } });
  await page.getByRole('button', { name: '준비 중 상태로 저장' }).click();
  await page.getByText('지금 처리 중 · 6번째').waitFor({ timeout: 120_000 });
  // From here storage answers each upload after 6 s, so the PDF of the current product is seen with every byte sent
  // but not yet acknowledged: “전송 완료 · 서버 응답 대기”, PDF 올리기 still current, 서버 검증 not started.
  await control({ shop: { putDelayMs: 6000 } });
  await page.locator('[aria-label="현재 상품의 단계"] [aria-current="step"]', { hasText: 'PDF 올리기' })
    .filter({ hasText: '서버 응답 대기' }).waitFor({ timeout: 60_000 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, '07-A-run-active');
  await at360(page, '07-A-run-active-360', false);
  await control({ shop: { putDelayMs: 0 } });
  await page.getByRole('heading', { name: /모두 등록됨/ }).waitFor({ timeout: 300_000 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, '08-A-run-full-success');
  await at360(page, '08-A-run-full-success-360', false);
  const batchA = new URL(page.url()).searchParams.get('batch')!;

  // ---------------------------------------------------------------- Fixture A: batch management tabs
  await page.goto(`/studio/products/bulk/${batchA}`);
  await page.getByRole('tab', { name: /등록 결과/ }).waitFor();
  await shot(page, '09-A-batch-results', { full: true });
  await at360(page, '09-A-batch-results-360', false);
  await page.getByRole('tab', { name: '시리즈·옵션' }).click();
  await shot(page, '10-A-batch-series-candidates');
  await page.getByRole('button', { name: /후보 55개 모두 선택/ }).click();
  await page.getByLabel(/선택한 55개 상품이/).check();
  await page.getByRole('button', { name: '55개를 시리즈에 넣기' }).click();
  await expect(page.getByText('55개 상품을 시리즈에 넣었습니다.')).toBeVisible();
  await shot(page, '10-A-batch-series-added');
  await page.getByRole('tab', { name: '가격' }).click();
  await shot(page, '11-A-batch-prices', { full: true });
  await page.getByRole('tab', { name: /^공개/ }).click();
  await page.getByRole('button', { name: /공개 가능한 \d+개 선택/ }).click();
  await shot(page, '12-A-batch-publish-preview', { full: true });
  await at360(page, '12-A-batch-publish-preview-360', false);
  await page.getByRole('button', { name: '선택 해제' }).click();

  // ---------------------------------------------------------------- Fixture B: stress (partial import, conflicts)
  const B: (Edition & { title?: string; price?: string })[] = [
    { ...all[0], title: '하루를 모으는 다이어리 1년 · 2027 · 세이지 — 매일 한 줄씩 기록하고 한 달마다 돌아보는 습관 노트, 월간 회고와 연간 목표 페이지, 독서·운동 트래커와 빈 노트 40쪽을 더한 특별 구성판', price: '' },
    { ...all[11], price: '' },
    { ...all[27] },
    { ...all[53] },
    { ...all[44] },
  ];
  const bName = (e: Edition) => `stress_${e.name}`;
  const bad = `${bName(all[30])}.pdf,${bName(all[30])}.jpg,diary,twelve,undated,,,,,sage,기간이 잘못된 행 (TEST ONLY),TEST ONLY,`;
  const csvBText = `﻿${[header, ...B.slice(0, 3).map((e) => csvLine(e, { title: e.title, price: e.price, pdf: `${bName(e)}.pdf`, cover: `${bName(e)}.jpg` })), bad,
    ...B.slice(3).map((e) => csvLine(e, { title: e.title, price: e.price, pdf: `${bName(e)}.pdf`, cover: `${bName(e)}.jpg` }))].join('\r\n')}\r\n`;
  const csvB = write(join(root, 'B', 'TEST-ONLY-stress-fixture-B.csv'), csvBText);
  const pdfsB = B.map((e, i) => write(join(root, 'B', 'pdf', `${bName(e)}.pdf`), pdfBytes(bName(e), 400 + i * 300)));
  const coversB = B.map((e) => coverFile(join(root, 'B'), e, `${bName(e)}.jpg`));
  const dupB = write(join(root, 'B', 'other-folder', `${bName(B[2])}.pdf`), pdfBytes(`${bName(B[2])}-different`, 350));
  await page.goto('/studio/products/bulk');
  await page.getByLabel('CSV 불러오기').setInputFiles(csvB);
  await page.getByLabel('PDF 여러 개').setInputFiles(pdfsB);
  await page.getByLabel('표지 이미지 여러 개').setInputFiles(coversB);
  await page.getByLabel('PDF 여러 개').setInputFiles(dupB);
  await expect(page.getByRole('group', { name: '제외된 CSV 행' })).toBeVisible();
  await expect(page.getByRole('button', { name: '검토하기' })).toBeDisabled();
  await shot(page, '13-B-files-partial-import-conflict', { full: true });
  await at360(page, '13-B-files-partial-import-conflict-360');
  await page.getByText('선택한 파일 보기·빼기').click();
  await page.getByRole('group', { name: 'PDF 연결 상태' }).getByRole('button', { name: '이름 충돌' }).click();
  await top(page, 'summary:has-text("선택한 파일 보기·빼기")');
  await shot(page, '14-B-selected-files-conflict-filter');
  await page.getByLabel(/제외된 1행은 이번 묶음에 넣지 않는 것을 확인했습니다/).check();
  await page.getByRole('button', { name: '검토하기' }).click();
  // A typed value, then the CSV again: the difference is a conflict the operator must resolve.
  const row4 = page.getByRole('listitem', { name: '상품 4', exact: true });
  await row4.getByRole('button', { name: /수정|문제 보기/ }).click();
  await row4.getByLabel('제목').fill('직접 고친 제목 (TEST ONLY)');
  await row4.getByRole('button', { name: '접기 (입력값 유지)' }).click();
  await page.getByRole('button', { name: 'A. 파일 준비로' }).click();
  await page.getByLabel('CSV 불러오기').setInputFiles(csvB);
  await expect(page.getByLabel(/제외된 1행은 이번 묶음에 넣지 않는 것을 확인했습니다/)).not.toBeChecked(); // a new import asks again
  await page.getByLabel(/제외된 1행은 이번 묶음에 넣지 않는 것을 확인했습니다/).check();
  await page.getByRole('button', { name: '검토하기' }).click();
  await page.getByRole('button', { name: /^저장 불가 \d/ }).click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, '15-B-review-blocked-filter', { full: true });
  await row4.getByRole('button', { name: /문제 보기|수정/ }).click();
  await row4.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, -80));
  await shot(page, '16-B-review-expanded-conflict');
  await at360(page, '16-B-review-expanded-conflict-360', false);
  // Resolve: CSV value accepted; the duplicate PDF removed (the affected product is named first); links confirmed.
  await row4.getByRole('button', { name: 'CSV 값으로 바꾸기' }).click();
  await page.getByRole('button', { name: 'A. 파일 준비로' }).click();
  await page.getByText('선택한 파일 보기·빼기').click();
  await page.getByRole('group', { name: 'PDF 연결 상태' }).getByRole('button', { name: '이름 충돌' }).click();
  await page.getByRole('button', { name: `PDF ${bName(B[2])}.pdf 빼기` }).last().click();
  await expect(page.getByRole('alertdialog', { name: '파일 빼기 확인' })).toHaveCount(0); // an unlinked duplicate goes without asking
  // A linked file: the affected product is named first; cancelled here.
  await page.getByRole('group', { name: 'PDF 연결 상태' }).getByRole('button', { name: '전체' }).click();
  await page.getByRole('button', { name: `PDF ${bName(B[1])}.pdf 빼기` }).click();
  await expect(page.getByRole('alertdialog', { name: '파일 빼기 확인' })).toContainText(B[1].title ?? titleOf(B[1]));
  await page.getByRole('alertdialog', { name: '파일 빼기 확인' }).scrollIntoViewIfNeeded();
  await shot(page, '17-B-remove-file-explained');
  await page.getByRole('alertdialog', { name: '파일 빼기 확인' }).getByRole('button', { name: '취소' }).click();
  const exact = page.getByRole('region', { name: '파일 맞추기' }).getByRole('button', { name: /이름이 정확히 같은 연결 모두 확인/ });
  if (await exact.count()) await exact.click();
  await page.getByRole('button', { name: '검토하기' }).click();
  // Row 3 lost its PDF link with the removal: relink it by hand.
  const blocked = page.getByRole('button', { name: /^저장 불가 \d/ });
  if (!(await blocked.innerText()).startsWith('저장 불가 0')) {
    await blocked.click();
    for (const item of await page.getByRole('listitem', { name: /^상품 \d+$/ }).all()) {
      const toggle = item.getByRole('button', { name: /문제 보기|수정/ });
      if (await toggle.count()) await toggle.click();
      const confirmPdf = item.getByLabel(/제안된 (PDF|표지) 연결 확인/);
      while (await confirmPdf.count()) await confirmPdf.first().check();
    }
    await page.getByRole('button', { name: /^전체 \d/ }).first().click();
  }
  await page.getByRole('button', { name: /펼친 행 모두 접기/ }).click().catch(() => undefined);
  await page.getByLabel(/표의 최종 값과 파일 연결을 모두 확인했습니다/).check();

  // Run 1: stop after the current product.
  await control({ shop: { putDelayMs: 700 } });
  await page.getByRole('button', { name: '준비 중 상태로 저장' }).click();
  await page.getByText('지금 처리 중 · 2번째').waitFor({ timeout: 60_000 });
  await page.getByRole('button', { name: '현재 상품 처리 후 중단' }).click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, '18-B-run-stop-requested');
  await page.getByRole('heading', { name: /중단됨/ }).waitFor({ timeout: 60_000 });
  await shot(page, '19-B-run-stopped', { full: true });
  await at360(page, '19-B-run-stopped-360', false);
  const batchB = new URL(page.url()).searchParams.get('batch')!;
  const other = await context.newPage();
  await other.setViewportSize({ width: 1440, height: 900 });
  await other.goto(`/studio/products/bulk/${batchB}`);
  await other.getByRole('heading', { name: /끝나지 않은 상품 이어서 하기/ }).waitFor();
  await shot(other, '20-B-recovery', { full: true });
  await at360(other, '20-B-recovery-360');
  await other.close();

  // Run 2: a refused upload (HTTP 500 from storage) and a lost answer whose state cannot be read (unresolved).
  await control({ shop: { failPut: 1, putDelayMs: 500 } });
  await page.getByRole('button', { name: '이어서 등록' }).click();
  await page.getByText('지금 처리 중 · 4번째').waitFor({ timeout: 60_000 });
  await control({ shop: { faults: [{ name: 'studio_register_asset', mode: 'lose' }, { name: 'studio_import_state', mode: 'error', code: 'CN_UNKNOWN' }, { name: 'studio_import_state', mode: 'error', code: 'CN_UNKNOWN' }] } });
  await page.getByRole('heading', { name: /일부 등록됨|등록되지 않음/ }).waitFor({ timeout: 120_000 });
  await control({ shop: { putDelayMs: 0, faults: [] } });
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, '21-B-run-partial-failure-unresolved', { full: true });
  for (const details of await page.locator('details:has(> summary:text("진단 정보"))').all()) await details.locator('summary').click();
  await page.getByRole('heading', { name: /실패한 상품/ }).scrollIntoViewIfNeeded();
  await shot(page, '22-B-run-failure-diagnostics');
  await at360(page, '21-B-run-partial-failure-unresolved-360');
  const unresolvedCount = await page.getByRole('list', { name: '결과 확인 필요한 상품' }).locator('> li').count();
  note(`run 2: unresolved products shown: ${unresolvedCount}`);
  if (unresolvedCount) {
    await page.getByRole('button', { name: '서버에서 결과 확인' }).click();
    await expect(page.getByRole('list', { name: '결과 확인 필요한 상품' })).toHaveCount(0);
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, '23-B-run-reconciled');
  }
  await page.getByRole('button', { name: '끝나지 않은 단계 다시 시도' }).first().click();
  await page.getByRole('heading', { name: /모두 등록됨/ }).waitFor({ timeout: 120_000 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, '24-B-run-full-success-after-retry');
  // Series-wide prices from a batch whose diaries collide with fixture A's: members outside the batch are named.
  await page.goto(`/studio/products/bulk/${batchB}?tab=series`);
  await page.getByRole('tabpanel').filter({ hasText: '시리즈 구성' }).waitFor();
  await shot(page, '25-B-batch-series-blocked', { full: true });
  await page.getByRole('tab', { name: '가격' }).click();
  await shot(page, '26-B-batch-prices-series-wide', { full: true });
  await at360(page, '26-B-batch-prices-series-wide-360', false);

  // ---------------------------------------------------------------- Product drawer (long title, readiness, validation)
  const state = await mockState();
  const long = state.shop.shopProducts.find((p: { title: string }) => p.title.startsWith('하루를 모으는 다이어리 1년 · 2027 · 세이지 —'));
  await page.goto(`/studio/products?edit=${long.slug}&tab=basic`);
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  await dialog.evaluate((node) => Promise.all(node.getAnimations().map((animation) => animation.finished)));
  await shot(page, '27-drawer-long-title');
  await dialog.getByRole('button', { name: '전체 제목 보기' }).click();
  await shot(page, '27-drawer-long-title-expanded');
  await dialog.getByRole('button', { name: '제목 접기' }).click();
  await dialog.getByLabel('기간(개월)').fill('99');
  await dialog.getByLabel('제목').fill('');
  await dialog.getByRole('button', { name: '정보 저장' }).click();
  await expect(dialog.getByRole('alert').filter({ hasText: '저장하지 않았습니다' })).toBeVisible();
  await shot(page, '28-drawer-validation-summary');
  await expect(dialog.getByLabel('기간(개월)')).toHaveValue('99'); // entered values kept
  await dialog.getByRole('tab', { name: '공개 설정' }).click();
  await shot(page, '29-drawer-readiness');
  await page.keyboard.press('Escape');
  await expect(dialog.getByText('저장하지 않은 변경이 있습니다.')).toBeVisible();
  await shot(page, '30-drawer-unsaved-guard');
  await dialog.getByRole('button', { name: '변경 버리고 닫기' }).click();
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto(`/studio/products?edit=${long.slug}&tab=publish`);
  await page.getByRole('dialog').waitFor();
  await page.waitForTimeout(400);
  await shot(page, '29-drawer-readiness-360');
  await page.setViewportSize({ width: 1440, height: 900 });

  // ---------------------------------------------------------------- Single product: complete, then partial
  const single = async (label: string, fail: boolean) => {
    await page.goto('/studio/products/new');
    await page.getByLabel('분류').selectOption('diary');
    await page.getByLabel('제목').fill(`하루를 모으는 다이어리 6개월 · 날짜 없음 · ${colourName.sage} (단품 ${label})`);
    await page.getByLabel('소개').fill('원하는 날부터 시작하는 6개월 다이어리 PDF입니다. (TEST ONLY 합성 소개)');
    await page.getByLabel('PDF', { exact: true }).setInputFiles(write(join(root, 'single', `single-${label}.pdf`), pdfBytes(`single-${label}`, 500)));
    await page.getByLabel('표지 이미지').setInputFiles(coverFile(join(root, 'single'), all[50]));
    await page.getByRole('button', { name: '검토하기' }).click();
    await page.getByLabel(/표의 최종 값과 파일 연결을 모두 확인했습니다/).check();
    if (fail) await control({ shop: { failPut: 1 } });
    // Cover uploads first; with failPut the cover is refused, the PDF continues.
    await page.getByRole('button', { name: '준비 중 상태로 저장' }).click();
    await page.getByRole('heading', { name: /상품 초안을 만들었습니다|파일 올리기가 끝나지 않았습니다/ }).waitFor({ timeout: 60_000 });
  };
  await single('완료', false);
  await shot(page, '31-single-complete');
  await at360(page, '31-single-complete-360', false);
  await single('부분', true);
  await shot(page, '32-single-partial');
  await page.getByRole('button', { name: '끝나지 않은 단계 다시 시도' }).click();
  await page.getByRole('heading', { name: '상품 초안을 만들었습니다' }).waitFor({ timeout: 60_000 });
  const made = (await mockState()).shop.shopProducts.filter((p: { title: string }) => p.title.includes('(단품 부분)')).length;
  expect(made).toBe(1);
  note(`single partial → retry: products with the partial title: ${made} (no duplicate)`);

  // ---------------------------------------------------------------- Sticky sidebar: viewport top / middle / bottom
  await page.goto(`/studio/products/bulk/${batchA}`);
  await page.getByRole('tab', { name: /등록 결과/ }).waitFor();
  const side = async () => page.evaluate(() => { const nav = document.querySelector('nav[aria-label="스튜디오 메뉴"]') ?? document.querySelector('aside'); const r = nav?.getBoundingClientRect(); return r ? { top: Math.round(r.top), bottom: Math.round(r.bottom) } : null; });
  const positions: Record<string, unknown> = {};
  for (const [label, where] of [['top', 0], ['middle', 0.5], ['bottom', 1]] as const) {
    await page.evaluate((f) => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * f), where);
    await page.waitForTimeout(150);
    positions[label] = { scrollY: await page.evaluate(() => Math.round(scrollY)), side: await side() };
    await shot(page, `33-sidebar-${label}`);
  }
  await page.evaluate(() => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * 0.5));
  await page.screenshot({ path: join(shotsRoot, '33-sidebar-fullpage-taken-while-scrolled.png'), fullPage: true });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: join(shotsRoot, '33-sidebar-fullpage-taken-at-top.png'), fullPage: true });
  note(`sidebar positions: ${JSON.stringify(positions)}`);

  // ---------------------------------------------------------------- Customer: mobile diary filters
  const published = all.slice(0, 50).map((e, i) => ({
    id: `7a7a7a7a-0000-4000-8000-${String(i + 1).padStart(12, '0')}`, slug: `diary-review-${String(i + 1).padStart(3, '0')}`, title: titleOf(e),
    description: 'TEST ONLY 합성 소개', cover_path: `/covers/${{ sage: 'diary-1year-dated-2027-sage.jpg', oatmeal: 'diary-6month-undated-oatmeal.jpg', dusty_blue: 'diary-2year-undated-dusty-blue.jpg', rose_beige: 'diary-3year-dated-2027-2029-rose-beige.jpg', aqua_2027: 'diary-5year-dated-2027-2031-aqua-2027.jpg' }[e.colour]}`,
    sort_order: 3000 + i, price_krw: ({ 6: 5000, 12: 10000, 24: 15000, 36: 20000, 48: 25000, 60: 30000 } as Record<number, number>)[e.months], status: 'published',
    category: 'diary', duration_months: e.months, dated: e.dated, year_from: e.from ?? null, month_from: e.dated ? 1 : null, year_to: e.to ?? null, month_to: e.dated ? 12 : null,
    colour: e.colour, issue_year: null, issue_month: null, series: null, verified: true,
    asset: { id: `8b8b8b8b-0000-4000-8000-${String(i + 1).padStart(12, '0')}`, object_path: `test/review-${i}.pdf`, byte_length: 1000, sha256: 'a'.repeat(64) },
  }));
  await control({ shop: { addProducts: published } });
  const customer = await browser.newPage({ viewport: { width: 360, height: 780 } });
  await customer.goto('http://127.0.0.1:3277/diaries?duration=12&colour=sage');
  await noOverflow(customer);
  await shot(customer, '34-diaries-filters-360-collapsed');
  await customer.locator('summary', { hasText: '필터' }).click();
  await shot(customer, '35-diaries-filters-360-open');
  await customer.goto('http://127.0.0.1:3277/diaries?year=2035&format=dated');
  await shot(customer, '36-diaries-filters-360-unavailable');
  await customer.setViewportSize({ width: 1440, height: 900 });
  await customer.goto('http://127.0.0.1:3277/diaries?duration=12');
  await shot(customer, '37-diaries-filters-desktop');
  await customer.close();

  writeFileSync(join(shotsRoot, 'NOTES.txt'), `${notes.join('\n')}\n`);
  await context.close();
});
