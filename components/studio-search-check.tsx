'use client';

import { Button } from '@mantine/core';
import { useState } from 'react';
import { checkKinds, checkPages, readPage, type CheckKind, type PageFacts, type Problem } from '@/lib/seo/page-check';
import s from '@/app/site.module.css';

type Result = { pages: number; pictures: number; problems: Problem[]; at: string };

/**
 * Opens every candidate page once, as a visitor gets it, and reads it. On request only: nothing runs by itself, nothing is kept and
 * nothing is sent to a search service. `signed`: a test deployment that asks for a login answers only with the cookies of this browser.
 */
export function SearchCheck({ paths, origin, open, signed }: { paths: readonly string[]; origin: string; open: boolean; signed: boolean }) {
  const [done, setDone] = useState<number | null>(null), [result, setResult] = useState<Result | null>(null);
  const each = async <T, R>(all: readonly T[], work: (one: T) => Promise<R>): Promise<R[]> => { const out: R[] = []; let at = 0; await Promise.all(Array.from({ length: 4 }, async () => { while (at < all.length) { const n = at++; out[n] = await work(all[n]); } })); return out; };
  const run = async () => {
    setDone(0); setResult(null); const credentials = signed ? 'same-origin' as const : 'omit' as const, ask = (path: string, method = 'GET') => fetch(path, { method, credentials, redirect: 'manual', signal: AbortSignal.timeout(20_000) });
    const pages = await each(paths, async (path): Promise<PageFacts> => { let facts: PageFacts; try { const answer = await ask(path); facts = readPage(path, answer.status, answer.ok ? await answer.text() : ''); } catch { facts = readPage(path, 0, ''); } setDone((n) => (n ?? 0) + 1); return facts; });
    const problems = checkPages(pages, { origin, open }), users = new Map<string, string>();
    for (const page of pages) for (const src of page.images) if (src.startsWith(`${origin}/`) && !users.has(src)) users.set(src, page.path);
    await each([...users], async ([src, path]) => { let good = false; try { const answer = await ask(src.slice(origin.length), 'HEAD'); good = answer.ok && !!answer.headers.get('content-type')?.startsWith('image/'); } catch { /* it did not open */ } if (!good) problems.push({ path, kind: 'image', text: `이미지가 열리지 않습니다: ${src}` }); });
    setResult({ pages: pages.length, pictures: users.size, problems, at: new Date().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' }) }); setDone(null);
  };
  const kinds = Object.keys(checkKinds) as CheckKind[];
  return <div data-search-check={result ? result.problems.length : done === null ? 'none' : 'running'}>
    <p className={s.meta}>후보 페이지 {paths.length}개를 한 번씩 열어 canonical, 언어 연결, 구조화 데이터, 이미지 주소를 확인합니다. 누를 때만 실행되며 검색엔진에는 아무것도 보내지 않습니다.</p>
    <p><Button variant="default" mih={44} disabled={done !== null || !paths.length} onClick={() => void run()}>{done === null ? '공개 페이지 점검' : `점검 중 ${done}/${paths.length}`}</Button></p>
    {!result && done === null && <p className={s.meta}>아직 점검하지 않았습니다 (미확인).</p>}
    {result && <div role="status"><p><strong>{result.problems.length ? `확인할 것 ${result.problems.length}건` : '문제를 찾지 못했습니다'}</strong> <span className={s.meta}>페이지 {result.pages}개 · 이미지 {result.pictures}개 · {result.at}</span></p>
      <div className={s.scroll}><table className={s.table}><tbody>{kinds.map((kind) => { const mine = result.problems.filter((one) => one.kind === kind); return <tr key={kind} data-check-kind={kind}><th scope="row">{checkKinds[kind]}</th><td>{mine.length ? <details><summary style={{ cursor: 'pointer', padding: '11px 0' }}>{mine.length}건</summary><ul className={s.plainList}>{mine.map((one, n) => <li key={n} style={{ overflowWrap: 'anywhere' }}><a href={one.path}>{one.path}</a> {one.text}</li>)}</ul></details> : '문제 없음'}</td></tr>; })}</tbody></table></div></div>}
  </div>;
}
