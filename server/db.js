import pg from 'pg';
import { PGlite } from '@electric-sql/pglite';
import { readFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { WindowsNodeFS } from './windows-nodefs.js';

export async function openDatabase({
  driver = process.env.DB_DRIVER || 'pglite',
  url = process.env.DATABASE_URL,
  path = process.env.PGLITE_PATH || '.data/sweety',
} = {}) {
  if (driver === 'pglite') {
    if (path !== 'memory://') await mkdir(dirname(resolve(path)), { recursive: true });
    const fs =
      process.platform === 'win32' && path !== 'memory://' ? new WindowsNodeFS(path) : undefined;
    const db = new PGlite(path, { fs });
    await db.waitReady;
    return {
      query: (sql, params) => db.query(sql, params),
      exec: (sql) => db.exec(sql),
      close: () => db.close(),
      driver,
    };
  }
  if (driver !== 'postgres') throw new Error('DB_DRIVER must be postgres or pglite.');
  if (!url) throw new Error('DATABASE_URL is required for PostgreSQL.');
  const pool = new pg.Pool({
    connectionString: url,
    max: 10,
    ssl: process.env.PG_SSL === 'true' ? { rejectUnauthorized: true } : false,
  });
  await pool.query('SELECT 1');
  return {
    query: (sql, params) => pool.query(sql, params),
    exec: (sql) => pool.query(sql),
    close: () => pool.end(),
    driver,
  };
}

export async function migrate(db) {
  await db.exec(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'));
}
