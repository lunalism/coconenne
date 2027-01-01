// Which products show a built-in picture, so that its original on this site is not given for a product that was taken back. Pure module.
import { issues } from '../catalog.ts';
import { freeKeys } from '../content/free-keys.ts';
import { diaryPreviewColours, diaryPreviewGroups } from '../diary-previews.ts';
import { koreanEditions } from '../i18n/catalog/korean-series.ts';

export type Owners = { workbooks: readonly string[] } | { diary: string } | { group: string; colour: string | null };
const workbooks = new Map<string, string[]>(), add = (src: string, key: string) => { workbooks.set(src, [...(workbooks.get(src) ?? []), key]); };
for (const issue of issues) add(issue.cover, issue.slug);
for (const [edition, free] of [['korean-handwriting-en', freeKeys.korean], ['korean-handwriting-ja', freeKeys.koreanJa]] as const) {
  const { entries, free: sample } = koreanEditions[edition];
  for (const entry of [...entries, sample]) for (const src of [entry.cover, entry.preview]) add(src, entry.slug ?? free);
}
/** Null: no product of this site, so it is not given. */
export function ownersOf(src: string): Owners | null {
  const known = workbooks.get(src);
  if (known) return { workbooks: known };
  if (/^\/(?:covers\/bimoji-free-workbook|previews\/bimoji-free-workbook-p\d{2})\.jpg$/.test(src)) return { workbooks: [freeKeys.bimoji] };
  const month = /^\/previews\/(bimoji-monthly-\d{2})-p\d{2}\.jpg$/.exec(src)?.[1], issue = month && issues.find((one) => one.cover === `/covers/${month}.jpg`);
  if (issue) return { workbooks: [issue.slug] };
  const diary = /^\/covers\/(diary-\d{6})\.jpg$/.exec(src)?.[1];
  if (diary) return { diary };
  const page = /^\/previews\/diary\/diary-(.+)-p(\d{3})\.jpg$/.exec(src);
  for (const group of page ? diaryPreviewGroups : []) for (const colour of diaryPreviewColours) if (page![1] === `${group.key}-${colour.replace('_', '-')}`) {
    const every = group.pages.find((one) => one.page === Number(page![2]))?.everyColour;
    return { group: group.key, colour: every ? colour : null }; // a page printed in one colour only is shown with all of them
  }
  return null;
}
