'use client';

import { Button } from '@mantine/core';
import { useSyncExternalStore } from 'react';
import type { Preview } from '@/lib/previews';
import type { DiaryEdition } from '@/lib/diary-previews-en';
import type { CatalogMessages } from '@/lib/i18n/messages/catalog';
import { Ko } from '@/components/ko-text';
import { PreviewGallery } from '@/components/preview-gallery';
import s from '@/app/site.module.css';

export type EditionPreview = { items: readonly Preview[]; facts: string };

// The chosen edition lives outside the page component: another colour or duration is another product page, and the
// choice must still be there. It lasts until the site is loaded again; nothing is written to the browser.
let chosen: DiaryEdition | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const choose = (edition: DiaryEdition) => { chosen = edition; listeners.forEach((listener) => listener()); };

/**
 * The inside pages of a diary (DEC-075, DEC-125): the facts line, the edition choice when this build has both editions,
 * and the gallery. `first` is the edition shown until the visitor chooses, and the one shown without JavaScript.
 */
export function DiaryPreviews({ editions, first, label, action, choice, koText = false, labels }: {
  editions: { ko: EditionPreview; en?: EditionPreview }; first: DiaryEdition; label: string; action: string;
  choice: { legend: string; ko: string; en: string }; koText?: boolean; labels: CatalogMessages['gallery'];
}) {
  const edition = useSyncExternalStore(subscribe, () => chosen ?? first, () => first);
  const shown = (edition === 'en' && editions.en) || editions.ko;
  const text = (value: string) => (koText ? <Ko text={value} /> : value);
  return <>
    {editions.en && <div className={s.editionChoice} role="group" aria-label={choice.legend} data-preview-editions>
      {(['ko', 'en'] as const).map((key) => <Button key={key} size="sm" variant={edition === key ? 'light' : 'default'} aria-pressed={edition === key} onClick={() => choose(key)}>{choice[key]}</Button>)}
    </div>}
    {/* Facts first; the action sentence is its own line (DEC-079). The facts change with the edition, so they are announced. */}
    <div className={s.previewLede} data-preview-colours data-preview-edition={shown === editions.en ? 'en' : 'ko'}>
      <p aria-live={editions.en ? 'polite' : undefined}>{text(shown.facts)}</p>
      <p data-preview-action>{text(action)}</p>
    </div>
    <PreviewGallery items={shown.items} label={label} koText={koText} labels={labels} />
  </>;
}
