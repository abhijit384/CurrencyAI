import { AsyncLocalStorage } from 'node:async_hooks';
import { Pool, types, type PoolClient } from 'pg';
import type { DatabaseSync } from 'node:sqlite';
import { env } from './env.js';
import { migratePostgres } from './postgresSchema.js';

export const isPostgres = /^postgres(ql)?:\/\//.test(env.DATABASE_URL);
// Kept for existing local SQLite fixtures; production repositories use database below.
export const db = (isPostgres ? undefined : (await import('./sqliteDatabase.js')).db) as DatabaseSync;
types.setTypeParser(20, value => { const n = Number(value); if (!Number.isSafeInteger(n)) throw new Error('DATABASE_INTEGER_OUT_OF_RANGE'); return n; });
const pool = isPostgres ? new Pool({ connectionString: env.DATABASE_URL, max: 5,
  connectionTimeoutMillis: 15000, idleTimeoutMillis: 30000 }) : null;
pool?.on('error', () => console.error('[CurrencyAI Database] idle connection error'));
const scope = new AsyncLocalStorage<PoolClient | 'sqlite'>();
let queue = Promise.resolve();
async function sqliteLock<T>(work: () => Promise<T>): Promise<T> {
  const previous = queue; let release!: () => void;
  queue = new Promise<void>(resolve => { release = resolve; });
  await previous;
  try { return await work(); } finally { release(); }
}
function postgresSql(sql: string) {
  let i = 0;
  return sql.replace(/\?/g, () => '$' + ++i).replace(/MAX\(0, attempts_remaining - 1\)/g, 'GREATEST(0, attempts_remaining - 1)');
}
function databaseFailure(error: unknown): never {
  const code = (error as { code?: string }).code;
  // A transient database connection failure must not masquerade as an expired token.
  if (!code || !/^(23|42)/.test(code)) throw Object.assign(new Error('The database is temporarily unavailable. Please try again.'), {
    status: 503, code: 'DATABASE_UNAVAILABLE',
  });
  throw error;
}
export const database = {
  async all<T>(sql: string, ...params: (string | number | null)[]): Promise<T[]> {
    if (pool) {
      const client = scope.getStore();
      const result = await (client && client !== 'sqlite' ? client : pool).query(postgresSql(sql), params).catch(databaseFailure);
      return result.rows as T[];
    }
    const read = async () => db.prepare(sql).all(...params) as T[];
    return scope.getStore() ? read() : sqliteLock(read);
  },
  async get<T>(sql: string, ...params: (string | number | null)[]): Promise<T | undefined> {
    return (await this.all<T>(sql, ...params))[0];
  },
  async run(sql: string, ...params: (string | number | null)[]): Promise<number> {
    if (pool) {
      const client = scope.getStore();
      return (await (client && client !== 'sqlite' ? client : pool).query(postgresSql(sql), params).catch(databaseFailure)).rowCount ?? 0;
    }
    const write = async () => Number(db.prepare(sql).run(...params).changes);
    return scope.getStore() ? write() : sqliteLock(write);
  },
  async transaction<T>(work: () => Promise<T>): Promise<T> {
    if (scope.getStore()) return work();
    if (!pool) return sqliteLock(() => scope.run('sqlite', async () => {
      db.exec('BEGIN IMMEDIATE');
      try { const value = await work(); db.exec('COMMIT'); return value; }
      catch (error) { db.exec('ROLLBACK'); throw error; }
    }));
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await scope.run(client, work);
      await client.query('COMMIT'); return result;
    } catch (error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); }
  },
  async close() { if (pool) await pool.end(); else db.close(); },
};
if (pool) {
  try { await migratePostgres(pool); }
  catch { await pool.end(); throw new Error('DATABASE_INITIALIZATION_FAILED: verify private connection settings and schema permissions'); }
}
