import { config, assertConfig } from './config.js';
import { migrate } from './migrate.js';
import { closePool } from './db.js';

assertConfig();
if (config.runMigrationsOnStart) {
  try { await migrate(); } catch (e) { console.error('[migrate] failed, starting anyway:', e.message); }
}

const { default: app } = await import('./app.js');
const server = app.listen(config.port, () => console.log(`ASIF exam portal listening on :${config.port}`));

const shutdown = () => server.close(async () => { await closePool(); process.exit(0); });
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);