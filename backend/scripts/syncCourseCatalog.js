import { pathToFileURL } from 'node:url';
import { isLoopback, readSetupDatabaseConfig } from '../src/config.js';
import { createDatabasePool } from '../src/db/pool.js';
import { migrate } from './migrate.js';
import { seedDemoData } from './seedDemo.js';

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  let pool;
  try {
    const database = readSetupDatabaseConfig();
    if (!isLoopback(database.host) || !/^gu_tech_(demo|test)(_[a-z0-9]+)*$/.test(database.database)) {
      throw new Error('Course catalog sync requires a local demo or test database.');
    }
    pool = createDatabasePool(database);
    await migrate(pool);
    await seedDemoData(pool);
    console.info('Course catalog, registration permissions, and fictional student scope are up to date.');
  } catch (error) {
    console.error(`Course catalog sync failed (${error.code ?? error.message ?? 'check database setup'}).`);
    process.exitCode = 1;
  } finally {
    await pool?.end();
  }
}
