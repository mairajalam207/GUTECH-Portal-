import mysql from 'mysql2/promise';

// Pass values separately to pool.execute(sql, values) for all application queries.
export function createDatabasePool(config) {
  return mysql.createPool({
    ...config,
    timezone: 'Z',
    dateStrings: true,
    supportBigNumbers: true,
    bigNumberStrings: true,
    multipleStatements: false,
    connectionLimit: 10,
    queueLimit: 30,
    connectTimeout: 5_000,
  });
}
