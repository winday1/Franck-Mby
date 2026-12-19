import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const ALLOWED_STORE_KINDS = new Set<string>([
  'matches',
  'coupons',
  'notifications',
  'users',
  'settings',
  'comments',
  'chats',
  'locked_predictions',
  'challenges',
  'tribune_reactions',
  'player_ratings',
  'player_replies',
  'club_ratings',
  'club_subscriptions',
]);

export interface SqliteWindayRow {
  id: string;
  kind: string;
  payload: Record<string, unknown>;
  created_at: number;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'wescore.sqlite');

let dbInstance: DatabaseSync | null = null;

function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA synchronous = NORMAL;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS winday_data (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      payload TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_winday_data_kind ON winday_data (kind);
    CREATE INDEX IF NOT EXISTS idx_winday_data_created_at ON winday_data (created_at DESC);
  `);
  dbInstance = db;
  return db;
}

export function isValidKind(kind: unknown): kind is string {
  return typeof kind === 'string' && ALLOWED_STORE_KINDS.has(kind);
}

export function sqliteGetAllRows(): SqliteWindayRow[] {
  const db = getDb();
  const stmt = db.prepare(
    'SELECT id, kind, payload, created_at FROM winday_data WHERE kind != ? ORDER BY created_at DESC'
  );
  const rawRows = stmt.all('push_subscriptions');
  const results: SqliteWindayRow[] = [];

  for (const row of rawRows) {
    const id = typeof row.id === 'string' ? row.id : '';
    const kind = typeof row.kind === 'string' ? row.kind : '';
    if (!id || !isValidKind(kind)) continue;
    let payload: Record<string, unknown> = {};
    if (typeof row.payload === 'string') {
      try {
        const parsed = JSON.parse(row.payload);
        if (parsed && typeof parsed === 'object') {
          payload = parsed as Record<string, unknown>;
        }
      } catch {
        continue;
      }
    }
    const createdAt = Number(row.created_at) || Date.now();
    results.push({ id, kind, payload, created_at: createdAt });
  }

  return results;
}

export function sqliteUpsertRows(
  rows: Array<{ id: string; kind: string; payload: Record<string, unknown>; created_at?: number }>
): { count: number } {
  if (!Array.isArray(rows) || rows.length === 0) return { count: 0 };
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO winday_data (id, kind, payload, created_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      kind = excluded.kind,
      payload = excluded.payload,
      created_at = excluded.created_at
  `);

  let count = 0;
  db.exec('BEGIN');
  try {
    for (const row of rows) {
      if (!row || typeof row.id !== 'string') continue;
      const id = row.id.trim().slice(0, 240);
      if (!id || !isValidKind(row.kind)) continue;
      if (!row.payload || typeof row.payload !== 'object') continue;
      const serialized = JSON.stringify(row.payload);
      if (serialized.length > 250_000) continue;
      const createdAt =
        typeof row.created_at === 'number' && Number.isFinite(row.created_at) && row.created_at > 0
          ? Math.floor(row.created_at)
          : Date.now();
      stmt.run(id, row.kind, serialized, createdAt);
      count += 1;
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return { count };
}

export function sqliteDeleteById(id: string): { changes: number } {
  const cleanId = id.trim().slice(0, 240);
  if (!cleanId) return { changes: 0 };
  const db = getDb();
  const stmt = db.prepare('DELETE FROM winday_data WHERE id = ?');
  const info = stmt.run(cleanId);
  return { changes: Number(info.changes) || 0 };
}

export function sqliteDeleteByKind(kind: string): { changes: number } {
  if (!isValidKind(kind)) return { changes: 0 };
  const db = getDb();
  const stmt = db.prepare('DELETE FROM winday_data WHERE kind = ?');
  const info = stmt.run(kind);
  return { changes: Number(info.changes) || 0 };
}

export function sqliteGetStats(): { ok: boolean; engine: 'sqlite'; rowCount: number } {
  const db = getDb();
  const stmt = db.prepare('SELECT COUNT(*) as total FROM winday_data');
  const row = stmt.get();
  return {
    ok: true,
    engine: 'sqlite',
    rowCount: Number(row?.total) || 0,
  };
}
