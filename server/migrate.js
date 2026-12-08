import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { hashPassword } from './password.js';
import { config, assertConfig } from './config.js';
import { getPool, closePool } from './db.js';

const here = path.dirname(fileURLToPath(import.meta.url));

const DEFAULT_CATEGORIES = [
  ['French Grammar', 'Grammar, conjugation and sentence structure'],
  ['French Vocabulary', 'Words, meanings and everyday expressions'],
  ['Reading Comprehension', 'Read and understand French passages'],
  ['Listening Comprehension', 'Listen and answer audio questions'],
  ['Valeurs de la République', 'French Republic values, symbols, institutions and civic knowledge'],
];

/** Idempotent: safe to run on every deploy / start. */
export async function migrate() {
  const client = await getPool().connect();
  try {
    // Transaction-scoped lock: released automatically on COMMIT/disconnect, and safe behind Neon's pooler
    // (a session-level advisory lock can get stuck on a pooled connection and block every later start).
    await client.query('BEGIN');
    await client.query(`SET LOCAL lock_timeout = '20s'`);
    await client.query('SELECT pg_advisory_xact_lock(727001)');
    await client.query(readFileSync(path.join(here, 'schema.sql'), 'utf8'));

    await client.query('INSERT INTO settings (id) VALUES (1) ON CONFLICT DO NOTHING');

    const { rows } = await client.query('SELECT count(*)::int AS n FROM categories');
    if (rows[0].n === 0) {
      for (const [name, description] of DEFAULT_CATEGORIES) {
        await client.query('INSERT INTO categories (name, description) VALUES ($1,$2) ON CONFLICT DO NOTHING', [name, description]);
      }
    }

    // Bootstrap the first administrator from env vars (never from hard-coded credentials).
    const { username, password, name } = config.admin;
    if (username && password) {
      const exists = await client.query('SELECT 1 FROM users WHERE lower(username) = lower($1)', [username]);
      if (!exists.rowCount) {
        if (password.length < 10) throw new Error('ADMIN_PASSWORD must be at least 10 characters.');
        const hash = await hashPassword(password);
        await client.query(
          `INSERT INTO users (role, name, username, password_hash, source) VALUES ('admin',$1,$2,$3,'bootstrap')`,
          [name, username, hash],
        );
        console.log(`[migrate] created admin "${username}"`);
      }
    } else {
      const { rows: a } = await client.query(`SELECT count(*)::int AS n FROM users WHERE role='admin'`);
      if (a[0].n === 0) console.warn('[migrate] WARNING: no admin exists. Set ADMIN_USERNAME and ADMIN_PASSWORD and re-run.');
    }
    await client.query('COMMIT');
    console.log('[migrate] done');
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    assertConfig();
    await migrate();
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  } finally {
    await closePool();
  }
}