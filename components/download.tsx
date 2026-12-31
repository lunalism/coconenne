'use client';

import { Button, Checkbox } from '@mantine/core';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { DownloadNotice } from '@/components/notice-text';
import { noticeKindInfo } from '@/lib/commerce/notices';

async function post(endpoint: string, body: object, signal?: AbortSignal) {
  const response = await fetch(endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal,
  });
  if (!response.ok) throw new Error((await response.json()).error);
  return response;
}

/** Reads a response fully, reporting progress; returns exactly the bytes received. */
async function readAll(response: Response, expected: number | undefined, progress: (received: number) => void) {
  if (!response.body) return new Uint8Array(await response.arrayBuffer());
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.byteLength;
    if (expected && received > expected) throw new Error('예상보다 큰 파일을 받았습니다.');
    progress(received);
  }
  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/**
 * Reports one 'PDF 저장' click (DEC-082): fire and forget, after the save has already started, with one retry of the
 * same click id on a network or server error. A failure is silent: it never blocks or undoes the save. The report
 * says only that the button was pressed, not that a file was stored.
 */
function reportSave(endpoint: string, attempt: string) {
  const body = JSON.stringify({ action: 'saved', id: attempt, event: crypto.randomUUID() });
  const send = () => fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true });
  send().then((response) => (response.status >= 500 ? send() : response), () => send()).catch(() => undefined);
}

export type ConsentNotice = { id: string; title: string; body: string; activatedAt?: string | null };

/**
 * Receipt protocol client shared by the isolated demo (/api/demo/receipt, which
 * returns the PDF bytes) and production (/api/downloads, which returns a
 * short-lived signed Storage URL fetched directly by the browser). Both count
 * a receipt only after the server verifies the full byte length and SHA-256.
 * In production the customer accepts the owner-activated download notice and
 * its version id is recorded with the attempt.
 */
export function Download({ order, endpoint, fileName, consent, reportSaves = false }: {
  order: string; endpoint: string; fileName: string; consent?: ConsentNotice;
  /** Report each 'PDF 저장' click for the verified attempt (DEC-082); production only. */
  reportSaves?: boolean;
}) {
  const router = useRouter();
  const [agreed, setAgreed] = useState(false), agree = useRef<HTMLInputElement>(null);
  // Ticked before this script ran: see components/close-account-form.tsx.
  useEffect(() => { if (agree.current?.checked) setAgreed(true); }, []);
  const [status, setStatus] = useState('');
  const [file, setFile] = useState<Blob>();
  const [received, setReceived] = useState<string>();
  const [busy, setBusy] = useState(false);
  const controller = useRef<AbortController | null>(null);

  async function receive() {
    if (controller.current) return;
    const transfer = new AbortController();
    controller.current = transfer;
    setBusy(true);
    setFile(undefined);
    setReceived(undefined);
    setStatus('파일을 수신하고 있습니다.');
    let attempt: { id: string; proof?: string } | undefined;
    let acknowledging = false;
    try {
      if (!crypto.subtle) throw new Error('이 브라우저에서는 전체 파일 수신을 확인할 수 없습니다.');
      attempt = await (await post(endpoint, { action: 'issue', id: order, consent: agreed, consentDocument: consent?.id }, transfer.signal)).json();
      const response = await post(endpoint, { action: 'transfer', ...attempt }, transfer.signal);
      let bytes: Uint8Array;
      if (response.headers.get('Content-Type')?.includes('application/json')) {
        const grant: { url: string; bytes: number } = await response.json();
        const download = await fetch(grant.url, { signal: transfer.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
        if (!download.ok) throw new Error('파일 전송을 시작하지 못했습니다.');
        bytes = await readAll(download, grant.bytes, (received) =>
          setStatus(`파일을 수신하고 있습니다. ${Math.floor((100 * received) / grant.bytes)}%`));
      } else {
        bytes = new Uint8Array(await response.arrayBuffer());
      }
      const hash = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
      const digest = Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
      if (transfer.signal.aborted) throw new Error('수신이 중단되었습니다.');
      acknowledging = true;
      const result = await (await post(endpoint, { action: 'finish', ...attempt, bytes: bytes.byteLength, digest }, transfer.signal)).json();
      if (!result.verified) throw new Error('전체 파일 수신을 확인할 수 없습니다. 내역을 확인해 주세요.');
      setFile(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
      setReceived(attempt?.id);
      setStatus('전체 파일을 수신했습니다. PDF 저장 버튼으로 파일을 저장할 수 있습니다.');
    } catch (error) {
      if (attempt && !acknowledging) {
        await post(endpoint, { action: 'finish', ...attempt, failed: true }, AbortSignal.timeout(3000)).catch(() => undefined);
      }
      setStatus(acknowledging || !(error instanceof Error)
        ? '수신 확인 응답을 받지 못했습니다. 내역을 확인해 주세요.'
        : transfer.signal.aborted ? '수신을 중단했습니다.' : error.message);
    } finally {
      controller.current = null;
      setBusy(false);
      router.refresh();
    }
  }

  function save() {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    if (reportSaves && received) reportSave(endpoint, received);
  }

  return <div>
    {consent && <div style={{ marginBottom: 12 }}><DownloadNotice notice={consent} /></div>}
    <Checkbox ref={agree} checked={agreed} onChange={(event) => setAgreed(event.currentTarget.checked)}
      label={consent ? noticeKindInfo.download.agree : '즉시 제공 및 전체 파일 수신 후 단순 변심 환불 제한 안내를 확인했습니다.'} />
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
      <Button onClick={receive} disabled={!agreed || busy}>교재 파일 받기</Button>
      {busy && <Button variant="default" onClick={() => controller.current?.abort()}>수신 중단</Button>}
      {file && <Button variant="light" onClick={save}>PDF 저장</Button>}
    </div>
    <p role="status">{status}</p>
  </div>;
}
