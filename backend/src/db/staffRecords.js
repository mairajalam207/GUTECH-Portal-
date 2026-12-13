import { ApiError } from '../middleware/apiErrors.js';
import { isKnownRole } from './access.js';
import { inTransaction } from './transaction.js';

const scopedRecords = `
  SELECT r.id, r.summary, r.review_status AS reviewStatus
  FROM user_profiles u
  JOIN staff_assignments a ON a.user_id = u.id AND a.role_id = u.role_id
  JOIN student_records r ON r.department_id = a.department_id
  WHERE u.id = ?
`;

export async function listStaffRecords(database, profileId) {
  const [records] = await database.execute(`${scopedRecords} ORDER BY r.id`, [profileId]);
  return records;
}

export async function findStaffRecord(database, profileId, recordId) {
  const [[record]] = await database.execute(`${scopedRecords} AND r.id = ?`, [profileId, recordId]);
  return record;
}

export async function reviewStaffRecord(pool, { id: sessionId, context }, recordId) {
  const { profileId } = context;
  await inTransaction(pool, async (connection) => {
    // Lock profile, session, grant, assignment, then record. Fixture transitions
    // lock profile and sessions before changing assignments or profile access.
    const [[profile]] = await connection.execute(
      'SELECT role_id AS roleId, status FROM user_profiles WHERE id = ? FOR SHARE', [profileId],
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
       WHERE r.id = ? AND r.audience = 'staff' AND p.code = 'staff:records:review' FOR SHARE`,
      [profile.roleId],
    );
    if (!isKnownRole(grant?.code, 'staff')) throw new ApiError('ACCESS_DENIED');

    const [[target]] = await connection.execute(
      'SELECT department_id AS departmentId FROM student_records WHERE id = ?', [recordId],
    );
    if (!target) throw new ApiError('NOT_FOUND');
    const [[assignment]] = await connection.execute(
      `SELECT department_id FROM staff_assignments
       WHERE user_id = ? AND role_id = ? AND department_id = ? FOR SHARE`,
      [profileId, profile.roleId, target.departmentId],
    );
    if (!assignment) throw new ApiError('NOT_FOUND');
    const [[record]] = await connection.execute(
      `SELECT review_status AS status, reviewed_by_user_id AS reviewerId FROM student_records
       WHERE id = ? AND department_id = ? FOR UPDATE`,
      [recordId, target.departmentId],
    );
    if (!record) throw new ApiError('NOT_FOUND');

    if (record.status === 'reviewed') {
      const [[current]] = await connection.execute(
        'SELECT expires_at <= UTC_TIMESTAMP(6) AS expired FROM auth_sessions WHERE id = ? FOR SHARE',
        [sessionId],
      );
      if (Number(current.expired)) throw new ApiError('SESSION_EXPIRED');
      if (record.reviewerId !== profileId) throw new ApiError('REVIEW_CONFLICT');
      return;
    }
    const [update] = await connection.execute(
      `UPDATE student_records SET review_status = 'reviewed', reviewed_by_user_id = ?, reviewed_at = UTC_TIMESTAMP(6)
       WHERE id = ? AND EXISTS (
         SELECT 1 FROM auth_sessions WHERE id = ? AND expires_at > UTC_TIMESTAMP(6)
       )`,
      [profileId, recordId, sessionId],
    );
    if (update.affectedRows !== 1) throw new ApiError('SESSION_EXPIRED');
  });
}
