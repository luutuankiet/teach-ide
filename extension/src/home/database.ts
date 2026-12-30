// The home's database file. It holds only what can be read again from the small files, so a damaged
// one is left behind for a new one. No editor code.
import { mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import { digestOf, type Item, type Reading } from './read.ts';
import { isUnchanged, type Sources } from './sources.ts';

/** Raise it when a table or the shape of the answer changes. Each number has its own files. */
export const SCHEMA = 1;
const TABLES = `
CREATE TABLE IF NOT EXISTS answer (scope TEXT PRIMARY KEY, body TEXT NOT NULL, digest TEXT NOT NULL, used INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS source (scope TEXT, path TEXT, stamp TEXT NOT NULL, PRIMARY KEY (scope, path)) WITHOUT ROWID;
CREATE VIRTUAL TABLE IF NOT EXISTS item_text USING fts5(scope UNINDEXED, kind UNINDEXED, id UNINDEXED, title, aliases, body, tokenize = 'porter unicode61');
`;
const KEPT_SCOPES = 12;
const OLD_MS = 30 * 24 * 60 * 60 * 1000;
const FILE = /^home-(\d+)-(\d+)\.db$/;

export type Saved = { body: string; digest: string };
/** `scope` names one set of open folders: each has its own answer. */
export interface Store {
  readonly kind: 'file' | 'memory';
  /** Which file it is; 0 in memory. */
  readonly number: number;
  load(scope: string): Saved | null;
  sources(scope: string): Sources;
  /** False, with nothing saved, when a file changed since it was read. */
  save(scope: string, reading: Reading): boolean;
  close(): void;
}

/** Loads `node:sqlite` without its "experimental" warning. Every other warning still shows. */
function sqlite(): typeof import('node:sqlite') {
  const emit = process.emitWarning;
  process.emitWarning = ((warning: string | Error, ...rest: unknown[]) => {
    if (/^SQLite is an experimental feature/.test(String(warning))) return;
    (emit as Function).call(process, warning, ...rest);
  }) as typeof emit;
  try {
    const found = process.getBuiltinModule('node:sqlite');
    if (!found) throw new Error('this editor has no node:sqlite');
    return found;
  } finally { process.emitWarning = emit; }
}

const CORRUPT = 11;
const NOT_A_DATABASE = 26;
class Damaged extends Error {}
export const isDamage = (e: unknown) => e instanceof Damaged || [CORRUPT, NOT_A_DATABASE].includes(((e as { errcode?: number }).errcode ?? 0) & 0xff);

const itemKey = (i: Item) => JSON.stringify([i.kind, i.id, i.title, i.aliases, i.body]);

class SqliteStore implements Store {
  readonly kind = 'file';
  readonly number: number;
  private db: DatabaseSync;
  constructor(file: string, number: number) {
    this.number = number;
    this.db = new (sqlite().DatabaseSync)(file);
    try {
      this.db.exec('PRAGMA busy_timeout = 3000; PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;');
      const [check] = this.rows('PRAGMA quick_check(1)');
      if (check.quick_check !== 'ok') throw new Damaged(String(check.quick_check));
      this.inTransaction(() => { this.db.exec(TABLES); return true; });
    } catch (e) { this.db.close(); throw e; }
  }

  private rows(sql: string, ...values: SQLInputValue[]) { return this.db.prepare(sql).all(...values) as Record<string, string>[]; }

  private inTransaction(work: () => boolean): boolean {
    this.db.exec('BEGIN IMMEDIATE');
    let isDone = false;
    try { isDone = work(); } finally { if (this.db.isTransaction) this.db.exec(isDone ? 'COMMIT' : 'ROLLBACK'); }
    return isDone;
  }

  load(scope: string): Saved | null {
    const [row] = this.rows('SELECT body, digest FROM answer WHERE scope = ?', scope);
    if (!row) return null;
    if (digestOf(row.body) !== row.digest) throw new Damaged('the answer is not what was saved');
    return { body: row.body, digest: row.digest };
  }

  sources(scope: string): Sources {
    return new Map(this.rows('SELECT path, stamp FROM source WHERE scope = ?', scope).map((r) => [r.path, r.stamp]));
  }

  save(scope: string, reading: Reading): boolean {
    return this.inTransaction(() => {
      // Another window may have saved a newer answer while this one was read.
      if (!isStillTrue(reading.sources)) return false;
      this.db.prepare('INSERT OR REPLACE INTO answer VALUES (?, ?, ?, ?)').run(scope, reading.body, reading.digest, Date.now());
      this.saveSources(scope, reading.sources);
      this.saveItems(scope, reading.items);
      this.forgetOldScopes();
      return true;
    });
  }

  private saveSources(scope: string, wanted: Sources) {
    const had = this.sources(scope);
    const remove = this.db.prepare('DELETE FROM source WHERE scope = ? AND path = ?');
    const put = this.db.prepare('INSERT OR REPLACE INTO source VALUES (?, ?, ?)');
    for (const file of had.keys()) if (!wanted.has(file)) remove.run(scope, file);
    for (const [file, stamp] of wanted) if (had.get(file) !== stamp) put.run(scope, file, stamp);
  }

  /** Only the rows that differ are written. */
  private saveItems(scope: string, items: Item[]) {
    const wanted = new Map(items.map((item) => [itemKey(item), item]));
    const remove = this.db.prepare('DELETE FROM item_text WHERE rowid = ?');
    for (const row of this.rows('SELECT rowid, * FROM item_text WHERE scope = ?', scope)) {
      if (!wanted.delete(itemKey(row as unknown as Item))) remove.run(row.rowid);
    }
    const add = this.db.prepare('INSERT INTO item_text (scope, kind, id, title, aliases, body) VALUES (?, ?, ?, ?, ?, ?)');
    for (const i of wanted.values()) add.run(scope, i.kind, i.id, i.title, i.aliases, i.body);
  }

  private forgetOldScopes() {
    for (const { scope } of this.rows('SELECT scope FROM answer ORDER BY used DESC LIMIT -1 OFFSET ?', KEPT_SCOPES)) {
      for (const table of ['answer', 'source', 'item_text']) this.db.prepare(`DELETE FROM ${table} WHERE scope = ?`).run(scope);
    }
  }

  close() { this.db.close(); }
}

/** A stamp marked fresh never matches later, but the file is still the one that was read. */
const isStillTrue = (sources: Sources) => isUnchanged(new Map([...sources].map(([file, stamp]) => [file, stamp.replace(/:fresh$/, '')])));

/** Used when no file can be opened. The answers are the same; the next window reads everything again. */
export class MemoryStore implements Store {
  readonly kind = 'memory';
  readonly number = 0;
  private saved = new Map<string, Reading>();
  load(scope: string) { return this.saved.get(scope) ?? null; }
  sources(scope: string): Sources { return this.saved.get(scope)?.sources ?? new Map(); }
  save(scope: string, reading: Reading) {
    if (!isStillTrue(reading.sources)) return false;
    this.saved.set(scope, reading);
    return true;
  }
  close() { this.saved.clear(); }
}

/** Files nobody touched for a month: damaged ones, and those of other versions. */
function removeLeftovers(folder: string, current: string) {
  for (const name of readdirSync(folder)) {
    const base = name.replace(/-(wal|shm)$/, '');
    if (!FILE.test(base) || base === current) continue;
    try { if (Date.now() - statSync(path.join(folder, name)).mtimeMs > OLD_MS) rmSync(path.join(folder, name)); } catch { /* another window did it, or has it open */ }
  }
}

/**
 * Opens the file with the highest number. When it is damaged the next number is used, so windows
 * that find the damage together also agree on the new file, and none loses the file it has open.
 * `after` is the number of a file whose damage showed only in use.
 */
export function openStore(folder: string, after = 0): Store {
  mkdirSync(folder, { recursive: true });
  const numbers = readdirSync(folder).flatMap((name) => { const m = FILE.exec(name); return m && Number(m[1]) === SCHEMA ? [Number(m[2])] : []; });
  const first = Math.max(after + 1, ...numbers);
  for (let number = first; ; number++) {
    const name = `home-${SCHEMA}-${number}.db`;
    try {
      const store = new SqliteStore(path.join(folder, name), number);
      removeLeftovers(folder, name);
      return store;
    } catch (e) { if (!isDamage(e) || number >= first + 3) throw e; }
  }
}
