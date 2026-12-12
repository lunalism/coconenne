// Accumulating file selection for Studio bulk registration (DEC-068). Pure: the component supplies the files and
// a content comparison. A file is "the same" as one already selected only when its name, size and modification
// time match AND its bytes have the same SHA-256 (the comparison); a name alone never proves identity.

export type SelectedFile = { key: string; name: string; size: number; lastModified: number };

/** Largest file the browser hashes to recognise a repeat selection; above it a same-name file is kept as a separate, ambiguous file. */
export const SAME_FILE_HASH_MAX = 200 * 1024 * 1024;

export type MergeResult<T extends SelectedFile> = {
  /** Files to append (new keys). */
  added: T[];
  /** Incoming files recognised as already selected (not added again). */
  repeated: T[];
  /** Names that now belong to more than one different selected file. */
  ambiguous: string[];
};

/**
 * Adds incoming files to a selection. A repeat of a selected file (same name, size, modification time and content)
 * is skipped; a different file with a selected file's name is added and its name reported as ambiguous. Files in
 * the same pick are compared with each other too. `same` compares contents (e.g. SHA-256 of both); it returns false
 * when it cannot decide, so an undecided repeat is kept as ambiguous rather than merged.
 */
export async function mergeSelection<T extends SelectedFile>(existing: readonly T[], incoming: readonly T[],
  same: (a: T, b: T) => Promise<boolean>): Promise<MergeResult<T>> {
  const result: MergeResult<T> = { added: [], repeated: [], ambiguous: [] };
  const pool: T[] = [...existing];
  for (const file of incoming) {
    const named = pool.filter((item) => item.name === file.name);
    let repeat = false;
    for (const candidate of named) {
      if (candidate.size === file.size && candidate.lastModified === file.lastModified && await same(candidate, file)) { repeat = true; break; }
    }
    if (repeat) { result.repeated.push(file); continue; }
    pool.push(file);
    result.added.push(file);
  }
  const counts = new Map<string, number>();
  for (const item of pool) counts.set(item.name, (counts.get(item.name) ?? 0) + 1);
  result.ambiguous = [...counts].filter(([, n]) => n > 1).map(([name]) => name);
  return result;
}

/** Names selected more than once (different files with the same name). */
export function duplicateNames(files: readonly { name: string }[]): Set<string> {
  const counts = new Map<string, number>();
  for (const file of files) counts.set(file.name, (counts.get(file.name) ?? 0) + 1);
  return new Set([...counts].filter(([, n]) => n > 1).map(([name]) => name));
}

/** Rows whose unfinished mapping uses one of the removed files (what removing them would undo). */
export function affectedRows<R extends { key: number; file: string | null; done: boolean }>(rows: readonly R[], removed: ReadonlySet<string>): R[] {
  return rows.filter((row) => !row.done && row.file !== null && removed.has(row.file));
}
