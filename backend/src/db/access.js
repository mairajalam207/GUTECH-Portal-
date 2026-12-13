const contextColumns = 'u.id AS profileId, u.display_name AS displayName, r.audience, r.code AS role, p.code AS grantCode';
const roleJoins = `
  JOIN roles r ON r.id = u.role_id
  LEFT JOIN role_permissions rp ON rp.role_id = r.id
  LEFT JOIN permissions p ON p.id = rp.permission_id
`;
const roleAudiences = new Map([
  ['student', 'student'],
  ['teacher', 'staff'],
  ['department_staff', 'staff'],
  ['chairperson', 'staff'],
  ['exam_office_staff', 'staff'],
  ['student_affairs_staff', 'staff'],
  ['system_administrator', 'staff'],
]);

export function isKnownRole(role, audience) {
  return roleAudiences.has(role) && roleAudiences.get(role) === audience;
}

function buildContext(rows) {
  if (rows.length === 0) return null;
  const [{ profileId, displayName, audience, role }] = rows;
  if (!isKnownRole(role, audience)) return null;
  const capabilities = rows.map(({ grantCode }) => grantCode).filter(Boolean);
  return { profileId, displayName, audience, role, capabilities };
}

export async function getProfileContext(database, profileId) {
  const [rows] = await database.execute(
    `SELECT ${contextColumns} FROM user_profiles u ${roleJoins}
     WHERE u.id = ? AND u.status = 'active' ORDER BY p.code`,
    [profileId],
  );
  return buildContext(rows);
}

export async function getLiveSessionContext(database, session) {
  const [rows] = await database.execute(
    `SELECT ${contextColumns} FROM auth_sessions s
     JOIN user_profiles u ON u.id = s.user_id ${roleJoins}
     WHERE s.id = ? AND u.firebase_uid = ? AND u.status = 'active'
       AND s.revoked_at IS NULL AND s.expires_at > UTC_TIMESTAMP(6)
     ORDER BY p.code`,
    [session.id, session.firebaseUid],
  );
  return buildContext(rows);
}
