// Studio → 미디어: what state a file is in, and how much room the files take. Pure module with relative imports.
//
// public.studio_media() calls a use “public” when a published version names the file. Whether visitors see that version is another question (its
// product may be hidden): it is answered by what visitors are given themselves, public.content_public and public.media_public.
import type { StudioMedia } from './content.ts';
import type { ContentKind } from '../content/content.ts';

export type UseState = StudioMedia['used'][number]['state'];
export type FileState = UseState | 'unused' | 'archived';
export const useNames: Record<UseState, string> = { public: '공개 중', hidden: '비공개', scheduled: '예약', draft: '초안', unknown: '공개 여부 확인 안 됨' };
export const stateNames: Record<FileState, string> = { ...useNames, unused: '미사용', archived: '보관' };

/** What visitors are given now: entries as “kind/key”, and files. Null when it could not be read. */
export type Visible = { entries: ReadonlySet<string>; files: ReadonlySet<string> } | null;
export const withVisible = (files: readonly StudioMedia[], visible: Visible): StudioMedia[] => files.map((file) => ({ ...file,
  used: file.used.map((use) => (use.state !== 'public' ? use : { ...use, state: !visible ? 'unknown' as const : visible.files.has(file.id) && visible.entries.has(`${use.kind}/${use.key}`) ? 'public' as const : 'hidden' as const })) }));
const order: readonly UseState[] = ['public', 'unknown', 'scheduled', 'hidden', 'draft'];
/** A file in one word: the most visible of its uses. */
export const stateOfFile = (file: Pick<StudioMedia, 'archived' | 'used'>): FileState => (file.archived ? 'archived' : order.find((state) => file.used.some((use) => use.state === state)) ?? 'unused');
/** Kinds whose visible entries have to be asked for. */
export const kindsInUse = (files: readonly StudioMedia[]): ContentKind[] => [...new Set(files.flatMap((file) => file.used.filter((use) => use.state === 'public').map((use) => use.kind)))];

export const sorts = { new: '최근 등록순', old: '오래된 등록순', big: '큰 용량순', small: '작은 용량순', name: '이름순' } as const;
export type MediaFilter = { q: string; kind: string; state: string; sort: string; /** The file whose details are open. */ open: string };
export const noMediaFilter: MediaFilter = { q: '', kind: '', state: '', sort: 'new', open: '' };
export function readMediaFilter(input: URLSearchParams | Record<string, string | string[] | undefined>): MediaFilter {
  const get = (name: string) => { const value = input instanceof URLSearchParams ? input.get(name) : input[name]; return typeof value === 'string' ? value.slice(0, 100) : ''; };
  return { q: get('q'), kind: ['image', 'video'].includes(get('kind')) ? get('kind') : '', state: Object.hasOwn(stateNames, get('state')) ? get('state') : '', sort: Object.hasOwn(sorts, get('sort')) ? get('sort') : 'new', open: /^[0-9a-f-]{36}$/.test(get('open')) ? get('open') : '' };
}
export const mediaQuery = (filter: MediaFilter) => new URLSearchParams(Object.entries(filter).filter(([name, value]) => value && !(name === 'sort' && value === 'new'))).toString();
const plain = (text: string) => text.normalize('NFKC').toLowerCase();
/** Files put away are shown only when they are asked for. */
export function pickMedia(files: readonly StudioMedia[], filter: MediaFilter): StudioMedia[] {
  const words = plain(filter.q).split(/\s+/).filter(Boolean), by = { new: (a: StudioMedia, b: StudioMedia) => b.created_at.localeCompare(a.created_at), old: (a: StudioMedia, b: StudioMedia) => a.created_at.localeCompare(b.created_at), big: (a: StudioMedia, b: StudioMedia) => b.bytes - a.bytes, small: (a: StudioMedia, b: StudioMedia) => a.bytes - b.bytes, name: (a: StudioMedia, b: StudioMedia) => a.name.localeCompare(b.name, 'ko', { numeric: true }) };
  return files.filter((file) => (filter.state ? stateOfFile(file) === filter.state : !file.archived) && (!filter.kind || file.kind === filter.kind) && words.every((word) => plain([file.name, file.alt.ko, file.alt.en, ...file.used.map((use) => use.key)].join(' ')).includes(word)))
    .sort((a, b) => by[filter.sort as keyof typeof by](a, b) || a.id.localeCompare(b.id));
}

export type Sum = { n: number; bytes: number };
export const sumOf = (files: readonly Pick<StudioMedia, 'bytes'>[]): Sum => ({ n: files.length, bytes: files.reduce((all, file) => all + file.bytes, 0) });
/** Smaller sizes by their area alone, where the storage was not asked. An estimate, and called one. */
export const sizesGuess = (file: Pick<StudioMedia, 'bytes' | 'width' | 'paths'>) => Math.round(Object.keys(file.paths).filter((size) => size !== 'original').reduce((all, size) => all + file.bytes * (Number(size) / file.width) ** 2, 0));
/** Files that could be the one being sent: the same kind, length and measure. Only these are read and compared. */
export const alike = (files: readonly StudioMedia[], made: { kind: 'image' | 'video'; bytes: number; width: number; height: number }) => files.filter((file) => file.kind === made.kind && file.bytes === made.bytes && file.width === made.width && file.height === made.height).slice(0, 3);

/** An object as the storage lists it: no content is read for this. */
export type Stored = { name: string; size: number | null; tag: string; at: string };
export type Room = { /** Files of Studio, by what they are. Archived and unused ones are counted here as well. */ originals: Sum; sizes: Sum; videos: Sum; copies: Sum; /** In both buckets, of files put away or used nowhere. */ archived: Sum; unused: Sum; /** Sent but not listed: a sending that stopped half-way, or one that is still going on. */ strays: Sum; /** When the last of those arrived. */ newest: string;
  /** Ids of files with the same length and mark. */ twins: string[][]; /** Pictures of the products built into the site. */ shop: Sum; /** In the public bucket, in neither of its two folders. */ loose: Sum; /** Objects whose size the storage does not tell. */ unknown: number };
/** `privately`: the bucket of Studio's files; `publicly`: the one visitors load from. */
export function roomOf(files: readonly StudioMedia[], privately: readonly Stored[], publicly: readonly Stored[]): Room {
  const nil = (): Sum => ({ n: 0, bytes: 0 }), room: Room = { originals: nil(), sizes: nil(), videos: nil(), copies: nil(), archived: nil(), unused: nil(), strays: nil(), newest: '', twins: [], shop: nil(), loose: nil(), unknown: 0 };
  const known = new Map(files.map((file) => [file.id, file])), marks = new Map<string, string[]>();
  const add = (sum: Sum, one: Stored) => { sum.n += 1; sum.bytes += one.size ?? 0; };
  const idle = (file: StudioMedia, one: Stored) => { const state = stateOfFile(file); if (state === 'archived') add(room.archived, one); else if (state === 'unused') add(room.unused, one); };
  for (const one of privately) {
    if (one.size === null) room.unknown += 1;
    const [id, name = ''] = one.name.split('/'), file = known.get(id);
    if (!file) { add(room.strays, one); if (!(room.newest >= one.at)) room.newest = one.at; continue; }
    const whole = name.startsWith('original.'); add(file.kind === 'video' ? room.videos : whole ? room.originals : room.sizes, one); idle(file, one);
    // A mark with a dash is not one of the whole content: such files were sent in pieces.
    if (whole && one.size && one.tag && !one.tag.includes('-')) { const mark = `${one.size}/${one.tag}`; marks.set(mark, [...marks.get(mark) ?? [], id]); }
  }
  for (const one of publicly) {
    if (one.size === null) room.unknown += 1;
    if (!one.name.startsWith('media/')) { add(one.name.startsWith('p/') ? room.shop : room.loose, one); continue; }
    add(room.copies, one); const file = known.get(one.name.split('/')[1]); if (file) idle(file, one);
  }
  room.twins = [...marks.values()].filter((ids) => ids.length > 1);
  return room;
}

export type Held = { name: string; /** Null: its list could not be read, or not to the end. */ sum: Sum | null };
export type Group = { key: 'base' | 'studio' | 'other' | 'unsorted'; name: string; sum: Sum | null; lines: { name: string; sum: Sum | null }[] };
const places: Record<string, string> = { 'free-workbooks': '무료 교재 PDF', 'free-workbook-pages': '무료 교재 미리보기 그림', 'paid-workbooks': '예전 자체 판매용 PDF', 'product-covers': '예전 상품 표지' };
const together = (sums: readonly (Sum | null)[]): Sum | null => sums.reduce<Sum | null>((all, one) => all && one && { n: all.n + one.n, bytes: all.bytes + one.bytes }, { n: 0, bytes: 0 });
/** Everything this project stores, in four parts that add up to the whole. Archived and unused files are inside Studio's part and are not added again. `others`: the remaining buckets; null when nobody could say which there are. `sure`: both buckets of pictures were read to the end, with every size. */
export function storageOf(room: Room, others: readonly Held[] | null, sure: boolean): { groups: Group[]; whole: number | null } {
  const own = (name: string, sum: Sum) => ({ name, sum: sure ? sum : null }), rest = others ?? [{ name: '다른 저장소', sum: null }, { name: 'free-workbooks', sum: null }], lines = (known: boolean) => rest.filter((one) => Object.hasOwn(places, one.name) === known).map((one) => ({ name: places[one.name] ?? one.name, sum: one.sum }));
  const group = (key: Group['key'], name: string, all: Group['lines']): Group => ({ key, name, sum: together(all.map((line) => line.sum)), lines: all });
  const groups = [group('base', '기본 상품 자료', [own('기본 상품 그림', room.shop)]), group('studio', 'Studio 미디어', [own('그림 원본', room.originals), own('그림 변환본', room.sizes), own('공개용 사본', room.copies), own('영상', room.videos), own('목록에 없는 파일', room.strays)]),
    group('other', '기타 저장 자료', lines(true)), group('unsorted', '분류되지 않은 자료', [...lines(false), ...(room.loose.n || !sure ? [own('공개 그림 저장소의 다른 파일', room.loose)] : [])])];
  return { groups, whole: together(groups.map((one) => one.sum))?.bytes ?? null };
}
