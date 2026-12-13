import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { readSetupDatabaseConfig } from '../src/config.js';
import { createDatabasePool } from '../src/db/pool.js';

const migrations = new URL('../migrations/', import.meta.url);

export async function migrate(pool) {
  const connection = await pool.getConnection();
  let lockName;
  try {
    const [[{ databaseName }]] = await connection.query('SELECT DATABASE() AS databaseName');
    const databaseKey = createHash('sha256').update(databaseName).digest('hex').slice(0, 40);
    const candidate = `gu-tech:migrate:${databaseKey}`;
    const [[{ acquired }]] = await connection.execute('SELECT GET_LOCK(?, 10) AS acquired', [candidate]);
    if (Number(acquired) !== 1) throw new Error('The migration lock is unavailable.');
    lockName = candidate;
    await connection.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name VARCHAR(120) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
        checksum CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        applied_at DATETIME(6) NOT NULL
      ) ENGINE=InnoDB
    `);
    const [appliedRows] = await connection.query('SELECT name, checksum FROM schema_migrations ORDER BY name');
    const applied = new Map(appliedRows.map(({ name, checksum }) => [name, checksum]));
    const files = (await readdir(migrations)).filter((name) => /^\d{3}_[a-z_]+\.sql$/.test(name)).sort();
    const sources = await Promise.all(files.map(async (name) => {
      const sql = (await readFile(new URL(name, migrations), 'utf8')).replaceAll('\r\n', '\n');
      return { name, sql, checksum: createHash('sha256').update(sql).digest('hex') };
    }));
    for (const [index, row] of appliedRows.entries()) {
      const source = sources[index];
      if (source?.name !== row.name || source.checksum !== row.checksum) {
        throw new Error(`Applied migration history has changed at ${row.name}.`);
      }
    }
    for (const { name, sql, checksum } of sources) {
      if (applied.has(name)) continue;
      // Foundation files contain plain CREATE TABLE statements with no internal semicolons.
      // MySQL commits DDL independently, so IF NOT EXISTS makes partial files retryable.
      for (const statement of sql.split(';').map((part) => part.trim()).filter(Boolean)) {
        await connection.query(statement);
      }
      await connection.execute(
        'INSERT INTO schema_migrations (name, checksum, applied_at) VALUES (?, ?, UTC_TIMESTAMP(6))',
        [name, checksum],
      );
    }
  } finally {
    try {
      if (lockName) await connection.execute('SELECT RELEASE_LOCK(?)', [lockName]);
    } finally {
      connection.release();
    }
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  let pool;
  try {
    pool = createDatabasePool(readSetupDatabaseConfig());
    await migrate(pool);
    console.info('Database migrations are up to date.');
  } catch (error) {
    console.error(`Migrations failed (${error.code ?? 'check configuration or migration history'}).`);
    process.exitCode = 1;
  } finally {
    if (pool) await pool.end();
  }
}
