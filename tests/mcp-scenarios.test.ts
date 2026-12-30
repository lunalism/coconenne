// The fifty questions of tests/support/mcp-scenarios.ts against the lookups. Not a test of the voice.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptySeller } from '../lib/commerce/seller.ts';
import { policies } from '../lib/policies/index.ts';
import { ask, details } from './support/mcp.ts';
import { scenarios } from './support/mcp-scenarios.ts';

const stored = (locale: 'ko' | 'ja') => { const text = policies.refund[0].text[locale]!, row = (version: number, effective_on: string, content: unknown) => ({ version, effective_on, published_at: '2027-01-01T00:00:00Z', identity: { values: {} }, content });
  return { current: row(2, '2027-01-02', text), upcoming: row(3, '2027-02-01', { ...text, title: '예약된 새 규정' }), chosen: null, versions: [{ version: 3, effective_on: '2027-02-01', change_note: '예약된 새 규정' }, { version: 2, effective_on: '2027-01-02', change_note: 'x' }] }; };
test('MCP-50: fifty questions: ten Korean, ten English, ten Japanese, seven in other languages, thirteen compound', async (t) => {
  assert.deepEqual(['ko', 'en', 'ja', 'other', 'compound'].map((group) => scenarios.filter((item) => item.group === group).length), [10, 10, 10, 7, 13]);
  for (const item of scenarios) await t.test(`${item.n}. ${item.asked}`, () => {
    const before = item.change?.languages?.[0] === 'none', data = { ...details(item.change), seller: { values: { ...emptySeller(), support_email: 'mail@example.test' } }, assistant: null, ...(item.tool === 'get_policy' && { policy: before ? { current: null, upcoming: null, chosen: null, versions: [] } : stored(item.args.language as 'ko') }) };
    const out = ask(item.tool, item.args, data), text = JSON.stringify(out);
    assert.equal(out.status, item.status, text.slice(0, 600));
    if (item.price !== undefined) assert.equal(out.priceMinor, item.price);
    for (const part of item.has ?? []) assert.ok(text.includes(part), `${part} in ${text.slice(0, 900)}`);
    for (const part of item.not ?? []) assert.ok(!text.includes(part), `${part} not in ${text.slice(0, 900)}`);
    assert.ok(text.length < 9000, `${text.length} characters`);
  });
});
