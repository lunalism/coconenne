// Clauses shared by two versions of the same policy. A pure copy: the Studio import gets the full text of each version.
import type { Clause, PolicyText } from './types.ts';

/** One clause of an earlier text under the same address, with a new title or body where the situation has changed. */
export function keepClause(from: PolicyText, id: string, over: Partial<Pick<Clause, 'title' | 'body'>> = {}): Clause {
  const clause = from.clauses.find((entry) => entry.id === id);
  if (!clause) throw new Error(`Policy clause not found: ${id}`);
  return { ...clause, ...over };
}
