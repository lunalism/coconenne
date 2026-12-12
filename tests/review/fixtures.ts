// TEST ONLY fixtures for the visual review (session 47). Nothing here is production data.
//
// Fixture A (realistic): the 55 diary editions in the owner's naming scheme, realistic Korean titles, valid
// duration/date/colour combinations and the owner-approved duration prices. PDFs are synthetic (a PDF header and
// filler bytes, never a paid file). Covers are the real diary cover previews: the owner's local cover folder when it
// exists on this machine (read only, never copied into the repository), otherwise the five diary covers already in
// public/covers. Workbook covers are never used for diaries.
//
// Fixture B (stress): very long titles, missing prices, a CSV/typed conflict, an excluded CSV line, same-name files,
// and failures injected through the mock (refused upload, lost answers, unreadable server state).
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

export const colours = ['sage', 'oatmeal', 'dusty_blue', 'rose_beige', 'aqua_2027'] as const;
export const colourName: Record<string, string> = { sage: '세이지', oatmeal: '오트밀', dusty_blue: '더스티 블루', rose_beige: '로즈 베이지', aqua_2027: '아쿠아 2027' };
export const approved: Record<number, number> = { 6: 5000, 12: 10000, 24: 15000, 36: 20000, 48: 25000, 60: 30000 };
export type Edition = { name: string; folder: string; months: number; dated: boolean; from?: number; to?: number; colour: string };

export function editions(): Edition[] {
  const out: Edition[] = [];
  for (let y = 1; y <= 5; y += 1) {
    const to = 2026 + y;
    const years = y === 1 ? '2027' : `2027_${to}`;
    for (const c of colours) out.push({ name: `coconenne_${y}year_dated_${years}_photo_${c}`, folder: `${y}년/dated`, months: y * 12, dated: true, from: 2027, to, colour: c });
    for (const c of colours) out.push({ name: `coconenne_${y}year_undated_photo_${c}`, folder: `${y}년/undated`, months: y * 12, dated: false, colour: c });
  }
  for (const c of colours) out.push({ name: `coconenne_6month_undated_photo_${c}`, folder: '6개월', months: 6, dated: false, colour: c });
  return out;
}

const duration = (months: number) => (months === 6 ? '6개월' : `${months / 12}년`);
export const titleOf = (e: Edition) => `하루를 모으는 다이어리 ${duration(e.months)} · ${e.dated ? (e.from === e.to ? `${e.from}` : `${e.from}–${e.to}`) : '날짜 없음'} · ${colourName[e.colour]}`;
const descriptionOf = (e: Edition) => (e.dated
  ? `하루를 모으는 ${duration(e.months)}. ${e.from}년 1월부터 ${e.to}년 12월까지 날짜가 들어 있는 다이어리 PDF입니다. (TEST ONLY 합성 소개)`
  : `원하는 날부터 시작하는 ${duration(e.months)} 다이어리 PDF입니다. 날짜는 직접 적습니다. (TEST ONLY 합성 소개)`);

const quote = (value: string | number) => { const text = String(value); return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text; };
export const header = 'pdf_file,cover_file,category,duration_months,dated,year_from,year_to,month_from,month_to,colour,title,description,price_krw';
export const csvLine = (e: Edition, extra: { title?: string; price?: string | number; pdf?: string; cover?: string } = {}) => [
  extra.pdf ?? `${e.name}.pdf`, extra.cover ?? `${e.name}.jpg`, 'diary', e.months, e.dated ? 'dated' : 'undated', e.from ?? '', e.to ?? '',
  e.dated ? 1 : '', e.dated ? 12 : '', e.colour, extra.title ?? titleOf(e), descriptionOf(e), extra.price ?? approved[e.months]].map(quote).join(',');

/** A synthetic PDF of a realistic size (TEST ONLY content; deterministic per name). */
export function pdfBytes(name: string, kb: number) {
  const head = Buffer.from(`%PDF-1.4\n% TEST ONLY synthetic review fixture ${name}\n`);
  return Buffer.concat([head, Buffer.alloc(Math.max(0, kb * 1024 - head.length), 0x20), Buffer.from('\n%%EOF\n')]);
}

const ownerCovers = join(homedir(), 'Documents', '다이어리', '상품표지');
const publicCover: Record<string, string> = {
  sage: 'diary-1year-dated-2027-sage.jpg', oatmeal: 'diary-6month-undated-oatmeal.jpg', dusty_blue: 'diary-2year-undated-dusty-blue.jpg',
  rose_beige: 'diary-3year-dated-2027-2029-rose-beige.jpg', aqua_2027: 'diary-5year-dated-2027-2031-aqua-2027.jpg',
};
/** Where the cover previews came from (reported in the review notes). */
export const coverSource = () => (existsSync(join(ownerCovers, 'coconenne_1year_dated_2027_photo_sage.jpg')) ? 'owner-local' : 'public-diary-covers');

export function workdir() { return mkdtempSync(join(tmpdir(), 'coconenne-review-')); }
export const write = (path: string, body: Buffer | string) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, body); return path; };

/** Cover file for an edition, named exactly as the CSV names it. */
export function coverFile(root: string, e: Edition, name = `${e.name}.jpg`) {
  const target = join(root, '상품표지', name);
  if (existsSync(target)) return target;
  const owner = join(ownerCovers, `${e.name}.jpg`);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(existsSync(owner) ? owner : join(process.cwd(), 'public', 'covers', publicCover[e.colour]), target);
  return target;
}
