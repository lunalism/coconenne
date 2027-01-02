// 변경 기록 (Studio): every kind a migration writes has a Korean name, so that the list never shows a bare code.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { auditKinds } from '../lib/admin/audit.ts';

const folder = new URL('../supabase/migrations/', import.meta.url);

/** The `kind` argument of every insert into audit_events, as written. */
function kinds() {
  const out = new Map<string, string>();
  for (const file of readdirSync(folder).filter((name) => name.endsWith('.sql')).sort()) {
    const sql = readFileSync(new URL(file, folder), 'utf8').replace(/--[^\n]*/g, '');
    for (const [, columns, rest] of sql.matchAll(/insert\s+into\s+(?:public\.)?audit_events\s*\(([^)]*)\)\s*(?:values\s*\(|select)([^;]*);/gi)) {
      const at = columns.split(',').map((name) => name.trim()).indexOf('kind'), parts = [''];
      let depth = 0;
      for (const mark of rest) {
        if (mark === '(' || mark === '[') depth += 1;
        if (mark === ')' || mark === ']') depth -= 1;
        if (mark === ',' && depth === 0) parts.push(''); else parts[parts.length - 1] += mark;
      }
      assert.ok(at >= 0 && parts[at], file);
      out.set(parts[at].trim(), file);
    }
  }
  return out;
}

test('AUDIT-LABEL: every recorded kind has a Korean name', () => {
  const found = kinds(), missing: string[] = [];
  assert.ok(found.size > 80, `only ${found.size} found`);
  for (const [kind, file] of found) {
    if (/^'[a-z0-9_]+'$/.test(kind)) { if (!auditKinds.includes(kind.slice(1, -1))) missing.push(`${kind} (${file})`); continue; }
    // A choice between kinds names each after then or else; a prefix is completed by the database.
    for (const [, one] of kind.matchAll(/(?:then|else)\s+'([a-z0-9_]+)'/g)) if (!auditKinds.includes(one)) missing.push(`${one} (${file})`);
    for (const [, prefix] of kind.matchAll(/^'([a-z0-9_]+_)'\s*\|\|/g)) if (!auditKinds.some((one) => one.startsWith(prefix))) missing.push(`${prefix}… (${file})`);
  }
  assert.deepEqual(missing, []);
});
