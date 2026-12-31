// What pictures a build has, for next.config.ts. Pure of Next (node --test).
//
// The inside pages are not in the public repository. A build on the owner's computer has their folders; one made from GitHub has
// only the made sizes, fetched from the public bucket before the build (scripts/shop-pictures.mjs fetch). Either is enough.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import list from './pictures.json' with { type: 'json' };

type Entry = { id: string; avif: number[]; webp: number[] };
export function builtPictures(root: string, entries: Record<string, Entry> = list as Record<string, Entry>) {
  const at = (path: string) => existsSync(join(root, 'public', path));
  const all = (folder: string) => { const own = Object.entries(entries).filter(([key]) => key.startsWith(`${folder}/`)); return own.length > 0 && own.every(([, one]) => at(`shop-pictures/${one.id}-${one.webp[0]}.webp`) && at(`shop-pictures/${one.id}-${one.avif.at(-1)}.avif`)); };
  const have = (folder: string) => at(folder) || all(folder);
  return { DIARY_EN_PREVIEWS: have('/previews/diary-en') && have('/previews/diary-en-covers') ? '1' : '', WORKBOOK_PREVIEWS: ['ko', 'en', 'ja'].filter((code) => have(`/previews/workbook-${code}`)).join(','), SHOP_PICTURES: at('shop-pictures') ? '1' : '' };
}
