
import pg from 'pg';
import { config } from './config.js';

let pool;

export function getPool() {
  if (!pool) {
    pool = new pg.Pool({
      connectionString: config.databaseUrl,

      max: Number(process.env.PG_POOL_MAX || 5),

      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 20000,

      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
    });

    pool.on('error', (err) => {
      console.error('[pg] idle client error:', err.message);
    });

    pool.on('connect', () => {
      console.log('[pg] database client connected');
    });
  }

  return pool;
}

export const query = (text, params) =>
  getPool().query(text, params);

export async function tx(fn) {
  const client = await getPool().connect();

  try {
    await client.query('BEGIN');

    const out = await fn(client);

    await client.query('COMMIT');

    return out;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

export async function closePool() {
  if (pool) {
    await pool.end();
    pool = undefined;
  }
}
