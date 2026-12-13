import { exchangeWindowSeconds } from '../auth/firebaseIdentity.js';

export async function hasUsedSignIn(connection, profileId, authTime) {
  const [rows] = await connection.execute(
    'SELECT id FROM auth_sessions WHERE user_id = ? AND firebase_auth_time = ?',
    [profileId, authTime],
  );
  return rows.length > 0;
}

export async function insertSession(connection, profileId, authTime, digest, ttlMinutes) {
  await connection.execute(
    `INSERT INTO auth_sessions (user_id, firebase_auth_time, secret_hash, created_at, expires_at)
     VALUES (?, ?, ?, UTC_TIMESTAMP(6), TIMESTAMPADD(MINUTE, ?, UTC_TIMESTAMP(6)))`,
    [profileId, authTime, digest, ttlMinutes],
  );
}

export async function findSession(database, digest) {
  const [[session]] = await database.execute(
    `SELECT s.id, s.firebase_auth_time AS authTime, s.revoked_at AS revokedAt,
            s.expires_at <= UTC_TIMESTAMP(6) AS expired, u.firebase_uid AS firebaseUid,
            u.status AS profileStatus
     FROM auth_sessions s
     JOIN user_profiles u ON u.id = s.user_id
     WHERE s.secret_hash = ?`,
    [digest],
  );
  return session;
}

export async function revokeSession(database, digest) {
  await database.execute(
    `UPDATE auth_sessions SET revoked_at = UTC_TIMESTAMP(6)
     WHERE secret_hash = ? AND revoked_at IS NULL AND expires_at > UTC_TIMESTAMP(6)`,
    [digest],
  );
}

export async function pruneSessions(database) {
  const [result] = await database.execute(
    `DELETE FROM auth_sessions WHERE expires_at <= UTC_TIMESTAMP(6)
       AND firebase_auth_time < FLOOR(UNIX_TIMESTAMP()) - ?
     ORDER BY expires_at LIMIT 500`,
    [exchangeWindowSeconds],
  );
  return result.affectedRows;
}
