import { createHash, randomBytes } from 'node:crypto';
import mysql from 'mysql2/promise';
import { readDatabaseConfig, isLoopback } from '../../src/config.js';
import { createDatabasePool } from '../../src/db/pool.js';
import { migrate } from '../../scripts/migrate.js';

export async function useTestDatabase(t, env = process.env) {
  const database = `gu_tech_test_${randomBytes(8).toString('hex')}`;
  const options = readDatabaseConfig({
    DB_HOST: env.TEST_DB_HOST || '127.0.0.1',
    DB_PORT: env.TEST_DB_PORT,
    DB_NAME: database,
    DB_USER: env.TEST_DB_USER,
    DB_PASSWORD: env.TEST_DB_PASSWORD,
  });
  if (!isLoopback(options.host)) throw new Error('Test MySQL must use loopback.');
  const admin = await mysql.createConnection({ ...options, database: undefined });
  let pool;
  let created = false;
  t.after(async () => {
    try {
      if (pool) await pool.end();
    } finally {
      try {
        if (created) await admin.query('DROP DATABASE ??', [database]);
      } finally {
        await admin.end();
      }
    }
  });
  await admin.query('CREATE DATABASE ?? CHARACTER SET utf8mb4', [database]);
  created = true;
  pool = createDatabasePool(options);
  await migrate(pool);
  return pool;
}

export async function insertPortalSession(pool, {
  userId,
  now = new Date(),
  firebaseAuthTime = Math.floor(now.getTime() / 1000),
  expiresAt = new Date(now.getTime() + 60_000),
  revokedAt = null,
  secret = randomBytes(32).toString('base64url'),
}) {
  const secretHash = createHash('sha256').update(secret, 'base64url').digest();
  const [result] = await pool.execute(
    `INSERT INTO auth_sessions
      (secret_hash, user_id, firebase_auth_time, created_at, expires_at, revoked_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [secretHash, userId, firebaseAuthTime, now, expiresAt, revokedAt],
  );
  return { id: result.insertId, secret, firebaseAuthTime };
}
