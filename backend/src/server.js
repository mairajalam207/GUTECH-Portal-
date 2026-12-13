import { createApp } from './app.js';
import { createFirebaseAdmin } from './auth/firebaseAdmin.js';
import { readConfig } from './config.js';
import { createDatabasePool } from './db/pool.js';
import { pruneSessions } from './db/sessions.js';

let pool;
let firebase;
try {
  const config = readConfig();
  firebase = createFirebaseAdmin(config.firebase);
  pool = createDatabasePool(config.database);
  const app = createApp(config, { pool, auth: firebase.auth });
  const cleanup = setInterval(async () => {
    try {
      await pruneSessions(pool);
    } catch {
      console.error('Portal session cleanup failed.');
    }
  }, 15 * 60_000);
  cleanup.unref();
  const server = app.listen(config.port, '127.0.0.1', () => {
    console.info(`Portal API listening on 127.0.0.1:${config.port}`);
  });
  server.once('error', async (error) => {
    clearInterval(cleanup);
    console.error(`Portal API listener failed (${error.code ?? 'unknown'}).`);
    process.exitCode = 1;
    await Promise.allSettled([pool.end(), firebase.close()]);
  });
  const stop = () => {
    clearInterval(cleanup);
    server.close(async () => {
      await Promise.allSettled([pool.end(), firebase.close()]);
    });
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
} catch {
  console.error('Portal API startup failed. Check the runtime environment configuration.');
  process.exitCode = 1;
  await Promise.allSettled([pool?.end(), firebase?.close()]);
}
