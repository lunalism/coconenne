'use client';

import { Button, Checkbox } from '@mantine/core';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';

async function post(body: object, signal?: AbortSignal) {
  const response = await fetch('/api/receipt', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal,
  });
  if (!response.ok) throw new Error((await response.json()).error);
  return response;
}

export function Download({ order }: { order: string }) {
  const router = useRouter();
  const [consent, setConsent] = useState(false);
  const [status, setStatus] = useState('');
  const [file, setFile] = useState<Blob>();
  const [busy, setBusy] = useState(false);
  const controller = useRef<AbortController | null>(null);

  async function receive() {
    if (controller.current) return;
    const transfer = new AbortController();
    controller.current = transfer;
    setBusy(true);
    setFile(undefined);
    setStatus('파일을 수신하고 있습니다.');
    let attempt: { id: string; proof: string } | undefined;
    let acknowledging = false;
    try {
      if (!crypto.subtle) throw new Error('이 브라우저에서는 전체 파일 수신을 확인할 수 없습니다.');
      attempt = await (await post({ action: 'issue', id: order, consent }, transfer.signal)).json();
      const response = await post({ action: 'transfer', ...attempt }, transfer.signal);
      const bytes = await response.arrayBuffer();
      const hash = await crypto.subtle.digest('SHA-256', bytes);
      const digest = Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
      if (transfer.signal.aborted) throw new Error('수신이 중단되었습니다.');
      acknowledging = true;
      const result = await (await post({ action: 'finish', ...attempt, bytes: bytes.byteLength, digest }, transfer.signal)).json();
      if (!result.verified) throw new Error('전체 파일 수신을 확인할 수 없습니다. 내역을 확인해 주세요.');
      setFile(new Blob([bytes], { type: 'application/pdf' }));
      setStatus('전체 파일을 수신했습니다. PDF 저장 버튼으로 파일을 저장할 수 있습니다.');
    } catch (error) {
      if (attempt && !acknowledging) {
        await post({ action: 'finish', ...attempt, failed: true }, AbortSignal.timeout(3000)).catch(() => undefined);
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
    link.download = 'coconenne-demo-workbook.pdf';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  return <div>
    <Checkbox checked={consent} onChange={(event) => setConsent(event.currentTarget.checked)}
      label="즉시 제공 및 전체 파일 수신 후 단순 변심 환불 제한 안내를 확인했습니다." />
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
      <Button onClick={receive} disabled={!consent || busy}>교재 파일 받기</Button>
      {busy && <Button variant="default" onClick={() => controller.current?.abort()}>수신 중단</Button>}
      {file && <Button variant="light" onClick={save}>PDF 저장</Button>}
    </div>
    <p role="status">{status}</p>
  </div>;
}
