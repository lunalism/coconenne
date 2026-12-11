import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { findDemoBook as findBook } from './catalog.ts';
import { demoPdf } from '../pdf.ts';

export const profiles = [
  { id: 'reader', name: '체험 회원', role: 'customer' },
  { id: 'other', name: '다른 체험 회원', role: 'customer' },
  { id: 'operator', name: '체험 운영자', role: 'admin' },
] as const;
export type Profile = (typeof profiles)[number];
type Status = 'awaiting_payment' | 'paid' | 'cancelled' | 'refund_requested';
type AttemptStatus = 'issued' | 'transferring' | 'receipt_verified' | 'failed' | 'ambiguous';
export type Order = { id: string; member: string; slug: string; price: number; status: Status; created: string; confirmed: string | null; reason: string | null };
export type Attempt = { id: string; order_id: string; state: AttemptStatus; created: string; expires: string; received: string | null; version: string; bytes: number; digest: string };
export class DemoError extends Error {}
const now = () => new Date().toISOString();
const hash = (value: string | Uint8Array) => createHash('sha256').update(value).digest('hex');

export function openStore(path: string) {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, member TEXT NOT NULL, expires TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY, member TEXT NOT NULL, slug TEXT NOT NULL, price INTEGER NOT NULL,
      status TEXT NOT NULL, created TEXT NOT NULL, confirmed TEXT, reason TEXT
    );
    CREATE TABLE IF NOT EXISTS attempts (
      id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id), state TEXT NOT NULL,
      created TEXT NOT NULL, expires TEXT NOT NULL, received TEXT,
      version TEXT NOT NULL, bytes INTEGER NOT NULL, digest TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS archived (slug TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id),
      actor TEXT NOT NULL, kind TEXT NOT NULL, at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS outbox (order_id TEXT PRIMARY KEY REFERENCES orders(id), state TEXT NOT NULL);
    INSERT OR IGNORE INTO orders VALUES
      ('DEMO-101','reader','spring',8000,'paid','2026-12-05T01:00:00.000Z','2026-12-05T02:00:00.000Z',NULL),
      ('DEMO-102','reader','summer',8000,'awaiting_payment','2026-12-05T03:00:00.000Z',NULL,NULL),
      ('DEMO-103','other','autumn',9000,'paid','2026-12-05T04:00:00.000Z','2026-12-05T05:00:00.000Z',NULL);
    INSERT OR IGNORE INTO outbox VALUES ('DEMO-101','mock_queued'), ('DEMO-103','mock_queued');
  `);

  function transaction<T>(work: () => T) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  const order = (id: string) => db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as Order | undefined;
  const attempt = (id: string) => db.prepare('SELECT * FROM attempts WHERE id = ?').get(id) as Attempt | undefined;
  const audit = (id: string, actor: string, kind: string) =>
    db.prepare('INSERT INTO events(order_id, actor, kind, at) VALUES (?,?,?,?)').run(id, actor, kind, now());

  function owned(id: string, profile: Profile) {
    const row = order(id);
    if (!row || row.member !== profile.id) throw new DemoError('해당 주문에 접근할 수 없습니다.');
    return row;
  }

  function operator(profile: Profile) {
    if (profile.role !== 'admin') throw new DemoError('운영자 권한이 필요합니다.');
  }

  function attemptsFor(id: string) {
    return db.prepare('SELECT * FROM attempts WHERE order_id = ? ORDER BY created DESC').all(id) as Attempt[];
  }

  const isArchived = (slug: string) => !!db.prepare('SELECT slug FROM archived WHERE slug = ?').get(slug);

  return {
    close: () => db.close(),
    createSession(profile: Profile) {
      const token = randomUUID();
      db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(hash(token), profile.id, new Date(Date.now() + 8 * 3600_000).toISOString());
      return token;
    },
    session(token: string) {
      const row = db.prepare('SELECT member FROM sessions WHERE token = ? AND expires > ?').get(hash(token), now());
      return profiles.find((profile) => profile.id === row?.member);
    },
    endSession(token: string) { db.prepare('DELETE FROM sessions WHERE token = ?').run(hash(token)); },
    customerOrders: (profile: Profile) => db.prepare('SELECT * FROM orders WHERE member = ? ORDER BY created DESC').all(profile.id) as Order[],
    customerOrder: owned,
    history: (id: string, profile: Profile) => {
      owned(id, profile);
      return attemptsFor(id);
    },
    isArchived,
    setArchived(profile: Profile, slug: string, archived: boolean) {
      operator(profile);
      if (!findBook(slug)) throw new DemoError('교재를 찾을 수 없습니다.');
      if (archived) db.prepare('INSERT OR IGNORE INTO archived VALUES (?)').run(slug);
      else db.prepare('DELETE FROM archived WHERE slug = ?').run(slug);
    },
    placeOrder(profile: Profile, slug: string) {
      return transaction(() => {
        const book = findBook(slug);
        if (profile.role !== 'customer' || !book || isArchived(slug)) throw new DemoError('주문할 수 없는 교재입니다.');
        const existing = db.prepare("SELECT id FROM orders WHERE member = ? AND slug = ? AND status != 'cancelled'").get(profile.id, slug);
        if (existing) return String(existing.id);
        const id = randomUUID();
        db.prepare("INSERT INTO orders VALUES (?,?,?,?,'awaiting_payment',?,NULL,NULL)").run(id, profile.id, slug, book.price, now());
        audit(id, profile.id, 'order_created');
        return id;
      });
    },
    confirm(profile: Profile, id: string) {
      operator(profile);
      transaction(() => {
        const row = order(id);
        if (row?.status === 'paid') return;
        if (row?.status !== 'awaiting_payment') throw new DemoError('입금 대기 주문만 확인할 수 있습니다.');
        db.prepare("UPDATE orders SET status = 'paid', confirmed = ? WHERE id = ?").run(now(), id);
        db.prepare("INSERT INTO outbox VALUES (?, 'mock_queued')").run(id);
        audit(id, profile.id, 'mock_payment_confirmed');
      });
    },
    requestRefund(profile: Profile, id: string, reason: string) {
      return transaction(() => {
        const row = owned(id, profile);
        if (row.status === 'cancelled' || row.status === 'refund_requested') return;
        if (reason !== 'change' && reason !== 'remedy') throw new DemoError('요청 사유를 선택해 주세요.');
        const history = attemptsFor(id);
        if (reason === 'change' && history.some((item) => item.state === 'receipt_verified')) {
          throw new DemoError('단순 변심 환불은 제한됩니다. 교재에 문제가 있다면 구제 요청을 선택해 주세요.');
        }
        const status = row.status === 'awaiting_payment' ? 'cancelled' : 'refund_requested';
        db.prepare('UPDATE orders SET status = ?, reason = ? WHERE id = ?').run(status, reason, id);
        audit(id, profile.id, status);
      });
    },
    issue(profile: Profile, id: string) {
      return transaction(() => {
        const row = owned(id, profile);
        if (row.status !== 'paid') throw new DemoError('입금이 확인된 교재만 받을 수 있습니다.');
        const created = now();
        if (attemptsFor(id).some((item) => item.expires > created && ['issued', 'transferring'].includes(item.state))) {
          throw new DemoError('이미 진행 중인 요청이 있습니다. 잠시 후 다시 시도해 주세요.');
        }
        const bytes = demoPdf(row.slug);
        const attemptId = randomUUID();
        db.prepare("INSERT INTO attempts VALUES (?,?,'issued',?,?,NULL,'demo-1',?,?)")
          .run(attemptId, id, created, new Date(Date.now() + 120_000).toISOString(), bytes.length, hash(bytes));
        return attemptId;
      });
    },
    transfer(profile: Profile, id: string) {
      return transaction(() => {
        const item = attempt(id);
        if (!item) throw new DemoError('유효한 다운로드 요청이 필요합니다.');
        const row = owned(item.order_id, profile);
        if (row.status !== 'paid' || item.expires <= now() || item.state !== 'issued') {
          throw new DemoError('이 요청으로 파일을 받을 수 없습니다.');
        }
        db.prepare("UPDATE attempts SET state = 'transferring' WHERE id = ?").run(id);
        return demoPdf(row.slug);
      });
    },
    finish(profile: Profile, id: string, bytes: unknown, digest: unknown, failed: boolean) {
      return transaction(() => {
        const item = attempt(id);
        if (!item) throw new DemoError('다운로드 요청을 찾을 수 없습니다.');
        const row = owned(item.order_id, profile);
        if (item.state === 'receipt_verified' && !failed && bytes === item.bytes && digest === item.digest) return true;
        if (!['issued', 'transferring'].includes(item.state)) return false;
        const verified = item.state === 'transferring' && row.status === 'paid' && item.expires > now()
          && !failed && bytes === item.bytes && digest === item.digest;
        const state = verified ? 'receipt_verified' : failed ? 'failed' : 'ambiguous';
        db.prepare('UPDATE attempts SET state = ?, received = ? WHERE id = ?').run(state, verified ? now() : null, id);
        return verified;
      });
    },
    overview(profile: Profile) {
      operator(profile);
      return {
        orders: db.prepare('SELECT * FROM orders ORDER BY created DESC').all() as Order[],
        attempts: db.prepare('SELECT * FROM attempts ORDER BY created DESC').all() as Attempt[],
        outbox: db.prepare('SELECT order_id FROM outbox').all().map((row) => String(row.order_id)),
        events: db.prepare('SELECT * FROM events ORDER BY id DESC').all(),
      };
    },
  };
}

function demoDirectory() {
  const directory = process.env.COCONENNE_DEMO_DIR ?? join(process.cwd(), '.coconenne');
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  return directory;
}

export function operatorKey() {
  const file = join(demoDirectory(), 'operator-key');
  try {
    writeFileSync(file, randomUUID() + '\n', { flag: 'wx', mode: 0o600 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
  }
  return readFileSync(file, 'utf8').trim();
}

let database: ReturnType<typeof openStore> | undefined;
export function store() {
  database ??= openStore(join(demoDirectory(), 'demo.sqlite'));
  return database;
}

export function attemptLabel(item: Attempt) {
  if (item.state === 'issued' || item.state === 'transferring') {
    return item.expires <= now() ? (item.state === 'issued' ? '만료' : '확인 불가') : '수신 확인 대기';
  }
  return { receipt_verified: '전체 파일 수신 확인', failed: '실패 또는 중단', ambiguous: '확인 불가' }[item.state];
}
