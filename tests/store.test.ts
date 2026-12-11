import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openStore, profiles } from '../lib/demo/store.ts';

const [reader, other, admin] = profiles;
const digest = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

function fixture(t: { after: (fn: () => void) => void }) {
  const store = openStore(':memory:');
  t.after(() => store.close());
  return store;
}

test('T02/T12: customer records, admin operations and receipt delivery are authorized', (t) => {
  const store = fixture(t);
  assert.deepEqual(store.customerOrders(other).map(({ id }) => id), ['DEMO-103']);
  assert.throws(() => store.history('DEMO-101', other));
  assert.throws(() => store.confirm(reader, 'DEMO-102'));
  assert.throws(() => store.overview(reader));
  assert.throws(() => store.issue(reader, 'DEMO-102'));
  const id = store.issue(reader, 'DEMO-101');
  assert.throws(() => store.transfer(other, id));
  assert.throws(() => store.finish(other, id, 0, '', false));
  const token = store.createSession(reader);
  assert.equal(store.session(token), reader);
  store.endSession(token);
  assert.equal(store.session(token), undefined);
});

test('T03/T04: server price, archive, and repeated confirmations across connections', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'coconenne-test-'));
  const path = join(folder, 'demo.sqlite');
  const writer = openStore(path);
  const retry = openStore(path);
  t.after(() => {
    writer.close();
    retry.close();
    rmSync(folder, { recursive: true, force: true });
  });
  const id = writer.placeOrder(reader, 'autumn');
  assert.equal(writer.customerOrder(id, reader).price, 9000);
  assert.equal(writer.customerOrder(id, reader).status, 'awaiting_payment');
  assert.equal(retry.placeOrder(reader, 'autumn'), id);
  writer.confirm(admin, id);
  retry.confirm(admin, id);
  const { events, outbox } = retry.overview(admin);
  assert.equal(events.filter((row) => row.order_id === id && row.kind === 'mock_payment_confirmed').length, 1);
  assert.deepEqual(outbox.filter((entry) => entry === id), [id]);
  writer.setArchived(admin, 'autumn', true);
  assert.throws(() => retry.placeOrder(reader, 'autumn'));
  assert.ok(retry.issue(reader, id));
});

test('T06–T08: issuance, transfer and bad evidence do not count; verified replays count once', (t) => {
  const store = fixture(t);
  const first = store.issue(reader, 'DEMO-101');
  assert.equal(store.history('DEMO-101', reader)[0].state, 'issued');
  assert.throws(() => store.issue(reader, 'DEMO-101'));
  store.transfer(reader, first);
  assert.equal(store.history('DEMO-101', reader)[0].state, 'transferring');
  assert.equal(store.finish(reader, first, 12, 'bad', false), false);
  const second = store.issue(reader, 'DEMO-101');
  const bytes = store.transfer(reader, second);
  assert.throws(() => store.transfer(reader, second));
  assert.equal(store.finish(reader, second, bytes.length, digest(bytes), false), true);
  assert.equal(store.finish(reader, second, bytes.length, digest(bytes), false), true);
  assert.equal(store.history('DEMO-101', reader).filter((item) => item.state === 'receipt_verified').length, 1);
});

test('T09/T10/T21: refund suspends attempts; mandatory remedy remains available', (t) => {
  const store = fixture(t);
  const id = store.issue(reader, 'DEMO-101');
  const bytes = store.transfer(reader, id);
  store.requestRefund(reader, 'DEMO-101', 'change');
  assert.equal(store.finish(reader, id, bytes.length, digest(bytes), false), false);
  assert.throws(() => store.issue(reader, 'DEMO-101'));
  const otherId = store.issue(other, 'DEMO-103');
  const otherBytes = store.transfer(other, otherId);
  assert.equal(store.finish(other, otherId, otherBytes.length, digest(otherBytes), false), true);
  assert.throws(() => store.requestRefund(other, 'DEMO-103', 'change'));
  store.requestRefund(other, 'DEMO-103', 'remedy');
  assert.equal(store.customerOrder('DEMO-103', other).status, 'refund_requested');
});
