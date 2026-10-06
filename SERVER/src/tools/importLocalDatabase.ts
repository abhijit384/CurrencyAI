import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import { database, isPostgres } from '../config/database.js';
const tables = ['users', 'settings', 'history', 'otp_challenges', 'password_reset_challenges', 'password_reset_grants'] as const;
/** Explicit operator action only. Source is opened read-only; destination must be empty. */
async function main() {
  if (!isPostgres || !process.env.SOURCE_SQLITE_PATH || process.env.CONFIRM_DATABASE_IMPORT !== 'yes')
    throw new Error('IMPORT_REQUIRES_POSTGRES_SOURCE_PATH_AND_CONFIRMATION');
  const source = new DatabaseSync(resolve(process.env.SOURCE_SQLITE_PATH), { readOnly: true });
  try {
    source.exec('BEGIN');
    const snapshot = tables.map(table => {
      const present = source.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(table);
      if (!present) throw new Error('SOURCE_SCHEMA_INCOMPLETE');
      return { table, rows: source.prepare('SELECT * FROM ' + table).all() };
    });
    source.exec('COMMIT');
    await database.transaction(async () => {
      await database.run('SELECT pg_advisory_xact_lock(73194021)');
      // Lock all target tables before empty checks; no incoming writes can race import.
      await database.run('LOCK TABLE ' + tables.join(', ') + ' IN ACCESS EXCLUSIVE MODE');
      for (const table of tables) {
        const row = await database.get<{ count: number }>('SELECT COUNT(*) AS count FROM ' + table);
        if (row?.count) throw new Error('TARGET_NOT_EMPTY_IMPORT_ABORTED');
      }
      for (const { table, rows } of snapshot) {
        const columns = await database.all<{ column_name: string }>(
          'SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = ?', table);
        const allowed = new Set(columns.map(c => c.column_name));
        for (const row of rows) {
          const keys = Object.keys(row);
          if (keys.some(k => !allowed.has(k) || !/^[a-z_]+$/.test(k))) throw new Error('SOURCE_SCHEMA_MISMATCH');
          await database.run('INSERT INTO ' + table + ' (' + keys.join(',') + ') VALUES (' + keys.map(() => '?').join(',') + ')',
            ...keys.map(k => row[k] as string | number | null));
        }
      }
    });
    console.info('[CurrencyAI Database] local import complete (no user data logged)');
  } finally { source.close(); }
}
try { await main(); } catch { console.error('[CurrencyAI Database] import failed; destination transaction rolled back. Check source schema and empty target.'); process.exitCode = 1; }
finally { await database.close(); }
