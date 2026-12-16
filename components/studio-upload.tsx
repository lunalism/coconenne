'use client';

import { Button } from '@mantine/core';
import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import { useEditDrawer } from '@/components/studio-drawer';
import { finishUpload, prepareUpload } from '@/app/[locale]/studio/products/actions';
import { uploadFailure } from '@/lib/admin/batch';
import { coverIssue, pdfIssue } from '@/lib/admin/products';
import { errorMessage } from '@/lib/commerce/errors';
import s from '@/app/site.module.css';

export type UploadKind = 'cover' | 'pdf';
export type UploadOutcome = { ok: true; verified?: boolean } | { ok: false; message: string };

async function sha256(file: File) {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Browser → Storage upload for one product file: hash locally, get a signed upload URL for a path the
 * server chooses in the product's folder, PUT the bytes straight to Storage (never through the app),
 * then register it (a PDF is verified on the server against the stored object).
 */
export async function uploadProductFile(slug: string, kind: UploadKind, file: File, stage: (text: string) => void): Promise<UploadOutcome> {
  const problem = kind === 'cover' ? coverIssue(file) : pdfIssue(file);
  if (problem) return { ok: false, message: problem };
  const type = kind === 'pdf' ? 'application/pdf' : file.type;
  stage(kind === 'pdf' ? 'SHA-256 계산 중' : '준비 중');
  const digest = kind === 'pdf' ? await sha256(file) : '';
  const prepared = await prepareUpload(slug, kind, type, file.size);
  if (!prepared.ok) return { ok: false, message: prepared.message };
  stage('저장소로 올리는 중');
  let response: Response;
  try {
    response = await fetch(prepared.url, { method: 'PUT', headers: { 'content-type': type, 'x-upsert': 'false' }, body: file });
  } catch {
    return { ok: false, message: '저장소에 올리지 못했습니다. 연결을 확인하고 다시 시도해 주세요.' };
  }
  if (!response.ok) {
    // Described from the status and the storage's own error body only; a 5xx is never reported as a size problem.
    const failure = uploadFailure(response.status, await response.text().catch(() => ''));
    return { ok: false, message: `${errorMessage(failure.code) ?? '저장소가 업로드를 받지 않았습니다.'} (${failure.detail})` };
  }
  stage(kind === 'pdf' ? '등록 후 서버 검증 중' : '표지 등록 중');
  const finished = await finishUpload(slug, kind, prepared.path, file.size, digest);
  return finished.ok ? finished : { ok: false, message: finished.message };
}

/** One file picker + upload button for an existing product (Studio → 상품 → 관리). */
export function ProductFileUpload({ slug, kind, disabled = false }: { slug: string; kind: UploadKind; disabled?: boolean }) {
  const id = useId();
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const label = kind === 'cover' ? '표지 이미지' : '교재 PDF';
  // Inside the edit drawer: the drawer cannot be closed while this upload runs, and a chosen but not yet
  // uploaded file counts as an unsaved change (scope `upload-<kind>`) until it finishes.
  const drawer = useEditDrawer();
  const scope = `upload-${kind}`;
  const run = async () => {
    if (!file || busy) return;
    setBusy(true);
    drawer?.setBusy(scope, true);
    const outcome = await uploadProductFile(slug, kind, file, setStatus).catch(() => ({ ok: false as const, message: '처리하지 못했습니다. 다시 시도해 주세요.' }));
    setStatus(outcome.ok ? (kind === 'pdf' ? '올리기와 서버 검증을 마쳤습니다.' : '표지를 등록했습니다.') : outcome.message);
    setBusy(false);
    drawer?.setBusy(scope, false);
    if (outcome.ok) { setFile(null); drawer?.clean(scope); router.refresh(); }
  };
  return <div className={s.uploadRow} data-scope={scope}>
    <label htmlFor={id}>{label}</label>
    <input id={id} type="file" accept={kind === 'cover' ? 'image/jpeg,image/png,image/webp' : 'application/pdf,.pdf'} disabled={disabled || busy}
      onChange={(event) => { setFile(event.currentTarget.files?.[0] ?? null); setStatus(''); }} />
    <Button size="xs" variant="default" onClick={run} disabled={disabled || !file} loading={busy}>{kind === 'cover' ? '표지 올리기' : 'PDF 올리고 검증'}</Button>
    {busy && <><progress aria-label={`${label} 처리 중`} className={s.uploadProgress} /><span hidden data-drawer-busy={scope} /></>}
    <span role="status" aria-live="polite" className={s.cellNote}>{status}</span>
  </div>;
}
