import { ApiError } from '../middleware/apiErrors.js';
import { isKnownRole } from './access.js';
import { inTransaction } from './transaction.js';

function mapProfileRow(row) {
  if (!row) return null;
  return {
    profileId: row.profileId,
    displayName: row.displayName,
    audience: row.audience,
    role: row.role,
    hasPhoto: Boolean(row.mimeType),
    mimeType: row.mimeType ?? null,
    byteSize: row.byteSize ? Number(row.byteSize) : null,
    photoUpdatedAt: row.updatedAtIso ?? null,
    photoUrl: row.mimeType ? `/api/student/profile/photo?v=${row.photoVersion}` : null,
  };
}

async function lockStudentWriteContext(connection, sessionId, profileId) {
  const [[profile]] = await connection.execute(
    'SELECT role_id AS roleId, status FROM user_profiles WHERE id = ? FOR SHARE',
    [profileId],
  );
  if (profile?.status !== 'active') throw new ApiError('SIGN_IN_REQUIRED');

  const [[session]] = await connection.execute(
    `SELECT revoked_at AS revokedAt, expires_at <= UTC_TIMESTAMP(6) AS expired
     FROM auth_sessions WHERE id = ? AND user_id = ? FOR SHARE`,
    [sessionId, profileId],
  );
  if (!session || session.revokedAt) throw new ApiError('SIGN_IN_REQUIRED');
  if (Number(session.expired)) throw new ApiError('SESSION_EXPIRED');

  const [[grant]] = await connection.execute(
    `SELECT r.code FROM roles r
     JOIN role_permissions rp ON rp.role_id = r.id
     JOIN permissions p ON p.id = rp.permission_id
     WHERE r.id = ? AND r.audience = 'student' AND p.code = 'student:records:read' FOR SHARE`,
    [profile.roleId],
  );
  if (grant?.code !== 'student' || !isKnownRole(grant.code, 'student')) {
    throw new ApiError('ACCESS_DENIED');
  }
}

async function ensureSessionUnexpired(connection, sessionId) {
  const [[current]] = await connection.execute(
    'SELECT revoked_at AS revokedAt, expires_at <= UTC_TIMESTAMP(6) AS expired FROM auth_sessions WHERE id = ? FOR SHARE',
    [sessionId],
  );
  if (!current || current.revokedAt) throw new ApiError('SIGN_IN_REQUIRED');
  if (Number(current.expired)) throw new ApiError('SESSION_EXPIRED');
}

export async function getStudentProfile(database, profileId) {
  const [[row]] = await database.execute(
    `SELECT u.id AS profileId, u.display_name AS displayName, r.audience, r.code AS role,
            p.mime_type AS mimeType, p.byte_size AS byteSize,
            DATE_FORMAT(p.updated_at, '%Y-%m-%dT%H:%i:%s.%fZ') AS updatedAtIso,
            DATE_FORMAT(p.updated_at, '%Y%m%d%H%i%s%f') AS photoVersion
     FROM user_profiles u
     JOIN roles r ON r.id = u.role_id
     LEFT JOIN student_profile_photos p ON p.user_id = u.id
     WHERE u.id = ? AND u.status = 'active' AND r.audience = 'student' AND r.code = 'student'`,
    [profileId],
  );
  return mapProfileRow(row);
}

export async function getStudentProfilePhoto(database, profileId) {
  const [[photo]] = await database.execute(
    `SELECT p.mime_type AS mimeType, p.byte_size AS byteSize, p.image_data AS imageData, p.updated_at AS updatedAt
     FROM student_profile_photos p
     JOIN user_profiles u ON u.id = p.user_id
     JOIN roles r ON r.id = u.role_id
     WHERE p.user_id = ? AND u.status = 'active' AND r.audience = 'student' AND r.code = 'student'`,
    [profileId],
  );
  return photo ?? null;
}

export async function saveStudentProfilePhoto(pool, { id: sessionId, context }, { mimeType, imageData }) {
  const { profileId } = context;
  return inTransaction(pool, async (connection) => {
    await lockStudentWriteContext(connection, sessionId, profileId);
    await connection.execute(
      `INSERT INTO student_profile_photos (user_id, mime_type, byte_size, image_data, updated_at)
       VALUES (?, ?, ?, ?, UTC_TIMESTAMP(6))
       ON DUPLICATE KEY UPDATE
         mime_type = VALUES(mime_type),
         byte_size = VALUES(byte_size),
         image_data = VALUES(image_data),
         updated_at = VALUES(updated_at)`,
      [profileId, mimeType, imageData.length, imageData],
    );
    await ensureSessionUnexpired(connection, sessionId);
    return getStudentProfile(connection, profileId);
  });
}

export async function deleteStudentProfilePhoto(pool, { id: sessionId, context }) {
  const { profileId } = context;
  return inTransaction(pool, async (connection) => {
    await lockStudentWriteContext(connection, sessionId, profileId);
    await connection.execute('DELETE FROM student_profile_photos WHERE user_id = ?', [profileId]);
    await ensureSessionUnexpired(connection, sessionId);
    return getStudentProfile(connection, profileId);
  });
}
