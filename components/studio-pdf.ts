'use client';

import { rowsOf, type Row } from '@/lib/goods/book';
import { paperName } from '@/lib/goods/import';

// A PDF is opened in this browser alone: no page of it, and not the file, is sent anywhere. What leaves the computer are the pictures
// the operator chose (components/studio-picture.ts). PDF.js is loaded when the first file is opened.
const home = '/vendor/pdfjs-6.5.438/';
type Page = { getViewport(options: { scale: number }): { width: number; height: number }; render(options: object): { promise: Promise<void> }; getTextContent(): Promise<{ items: { str?: string; transform?: number[] }[] }>; cleanup(): void };
type Loaded = { numPages: number; getPage(page: number): Promise<Page>; getMetadata(): Promise<{ info?: Record<string, unknown> }> };
type Library = { GlobalWorkerOptions: { workerSrc: string }; getDocument(options: object): { promise: Promise<Loaded>; destroy(): Promise<void> } };
let library: Promise<Library> | null = null;
const pdfjs = () => (library ??= (import(/* turbopackIgnore: true */ /* webpackIgnore: true */ `${home}pdf.min.mjs`) as Promise<Library>).then((loaded) => { loaded.GlobalWorkerOptions.workerSrc = `${home}pdf.worker.min.mjs`; return loaded; }).catch((error) => { library = null; throw error; }));

export const maxPdfBytes = 300 * 1024 * 1024;
/** Width of a public page picture. Small print stays readable when enlarged; three sizes together are about 0.2–0.4 MB. */
export const pageWidth = 1400;
export class PdfError extends Error {}
/** The file is open and readable; one page of it did not become a picture. Not a matter of the connection. */
export class DrawError extends PdfError {}
export type OpenPdf = { pages: number; paper: string; sha256: string; draw(page: number, width: number): Promise<HTMLCanvasElement>; text(page: number): Promise<string>; /** The lines of a page with their size and place. */ rows(page: number): Promise<Row[]>; about(): Promise<{ title: string; subject: string }>; close(): Promise<void> };

export async function openPdf(file: File): Promise<OpenPdf> {
  if (file.size > maxPdfBytes) throw new PdfError('300MB가 넘는 PDF입니다. 용량을 줄인 파일로 다시 해 주세요.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!String.fromCharCode(...bytes.subarray(0, 1024)).includes('%PDF-')) throw new PdfError('PDF 파일이 아닙니다.');
  const sha256 = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  const task = (await pdfjs()).getDocument({ data: bytes, wasmUrl: `${home}wasm/`, isEvalSupported: false, enableXfa: false, verbosity: 0 });
  let loaded: Loaded;
  try { loaded = await task.promise; } catch (error) { await task.destroy(); throw new PdfError((error as Error).name === 'PasswordException' ? '암호가 걸린 PDF는 열 수 없습니다.' : 'PDF를 열지 못했습니다. 파일이 손상되지 않았는지 확인해 주세요.'); }
  const size = (await loaded.getPage(1)).getViewport({ scale: 1 });
  return { pages: loaded.numPages, paper: paperName(size.width, size.height), sha256,
    async draw(number, width) {
      const canvas = document.createElement('canvas');
      try {
        const page = await loaded.getPage(number), viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
        canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
        try { await page.render({ canvas, viewport, background: '#fff' }).promise; } finally { page.cleanup(); }
      } catch { canvas.width = 0; throw new DrawError(`${number}쪽 그림을 만들지 못했습니다.`); }
      return canvas;
    },
    async text(number) { const page = await loaded.getPage(number), content = await page.getTextContent(); page.cleanup(); return content.items.map((item) => item.str ?? '').join(' '); },
    async rows(number) { const page = await loaded.getPage(number), content = await page.getTextContent(), { height } = page.getViewport({ scale: 1 }); page.cleanup(); return rowsOf(content.items, height); },
    async about() { const info = (await loaded.getMetadata().catch(() => null))?.info ?? {}, word = (name: string) => (typeof info[name] === 'string' ? (info[name] as string).slice(0, 300) : ''); return { title: word('Title'), subject: word('Subject') }; },
    close: () => task.destroy() };
}
export const pdfProblem = (error: unknown) => (error instanceof PdfError ? error.message : 'PDF를 읽는 도구를 불러오지 못했습니다. 인터넷 연결을 확인한 뒤 다시 해 주세요.');
/** One small picture as an address that must be released with URL.revokeObjectURL. */
export async function smallPicture(pdf: OpenPdf, page: number, width = 180): Promise<string> {
  const canvas = await pdf.draw(page, width * 2);
  // A browser short of memory gives no picture and no error: that is a failure too.
  try { const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.8)); if (!blob) throw new Error('empty'); return URL.createObjectURL(blob); } catch { throw new DrawError(`${page}쪽 그림을 만들지 못했습니다.`); } finally { canvas.width = 0; }
}
