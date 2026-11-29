import { mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const SCHEMA = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');

export const MEMORY = ':memory:';

export function openDatabase(path = MEMORY) {
  if (path !== MEMORY) mkdirSync(dirname(path), { recursive: true });

  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON;');
  if (path !== MEMORY) {
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA busy_timeout = 5000;');
  }
  db.exec(SCHEMA);

  // Migrate existing Build 5 users table if password_hash column is missing
  const columns = db.prepare('PRAGMA table_info(users)').all();
  if (!columns.some((col) => col.name === 'password_hash')) {
    db.exec('ALTER TABLE users ADD COLUMN password_hash TEXT');
  }

  const bCols = db.prepare("PRAGMA table_info(bookings)").all();
  if (!bCols.some((c) => c.name === "refund_cents")) {
    db.exec("ALTER TABLE bookings ADD COLUMN refund_cents INTEGER");
  }
  if (!bCols.some((c) => c.name === "checked_in_at")) {
    db.exec("ALTER TABLE bookings ADD COLUMN checked_in_at TEXT");
  }
  return db;
}
