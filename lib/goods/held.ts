// A stored product or file as the registration screen takes it up. Pure module.
import type { StudioItem } from '../admin/content.ts';
import type { GoodsKind } from '../content/content.ts';
import { latestOf } from './board.ts';
import type { Held } from './register.ts';

export const heldOf = (row: StudioItem): Held => ({ kind: row.kind as GoodsKind, key: row.key, content: latestOf(row), draft: row.open?.state === 'draft' ? { id: row.open.id, revision: row.open.revision } : null, planned: row.open?.state === 'scheduled', live: !!row.current, shown: row.shown });
