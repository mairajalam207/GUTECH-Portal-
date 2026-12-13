import { ApiError } from '../middleware/apiErrors.js';
import { isKnownRole } from './access.js';
import { inTransaction } from './transaction.js';

export const MAX_SEMESTER_CREDITS = 18;

function mapCourseRow(row) {
  return {
    id: Number(row.id),
    catalogKey: row.catalogKey,
    semester: Number(row.semester),
    code: row.code,
    title: row.title,
    coreRequirement: row.coreRequirement ?? null,
    creditHours: row.creditHours === null ? null : Number(row.creditHours),
    isLab: Boolean(row.isLab),
    selectable: row.creditHours !== null,
    catalogNote: row.catalogNote ?? null,
  };
}

function mapRegistrationItem(row) {
  return {
    id: Number(row.courseId),
    catalogKey: row.catalogKey,
    semester: Number(row.catalogSemester),
    code: row.code,
    title: row.title,
    coreRequirement: row.coreRequirement ?? null,
    creditHours: Number(row.creditHours),
    isLab: Boolean(row.isLab),
  };
}

function groupRegistrations(headers, items, includeStudentDetails = false) {
  const itemsByRegistration = new Map();
  for (const item of items) {
    const registrationId = Number(item.registrationId);
    if (!itemsByRegistration.has(registrationId)) {
      itemsByRegistration.set(registrationId, []);
    }
    itemsByRegistration.get(registrationId).push(mapRegistrationItem(item));
  }

  return headers.map((row) => {
    const id = Number(row.id);
    const mapped = {
      id,
      semester: Number(row.semester),
      totalCredits: Number(row.totalCredits),
      status: row.status,
      decisionNote: row.decisionNote ?? null,
      submittedAt: row.submittedAt,
      decidedAt: row.decidedAt ?? null,
      department: {
        code: row.departmentCode,
        name: row.departmentName,
      },
      courses: itemsByRegistration.get(id) ?? [],
    };
    if (includeStudentDetails) {
      mapped.student = {
        profileId: Number(row.studentProfileId),
        displayName: row.studentDisplayName,
      };
      mapped.decidedByName = row.decidedByName ?? null;
    }
    return mapped;
  });
}

async function lockContextWithPermission(connection, sessionId, profileId, audience, permission) {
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
     WHERE r.id = ? AND r.audience = ? AND p.code = ? FOR SHARE`,
    [profile.roleId, audience, permission],
  );
  if (!isKnownRole(grant?.code, audience)) throw new ApiError('ACCESS_DENIED');
  return profile;
}

async function ensureSessionUnexpired(connection, sessionId) {
  const [[current]] = await connection.execute(
    'SELECT revoked_at AS revokedAt, expires_at <= UTC_TIMESTAMP(6) AS expired FROM auth_sessions WHERE id = ? FOR SHARE',
    [sessionId],
  );
  if (!current || current.revokedAt) throw new ApiError('SIGN_IN_REQUIRED');
  if (Number(current.expired)) throw new ApiError('SESSION_EXPIRED');
}

export async function listCourses(database) {
  const [rows] = await database.execute(
    `SELECT id, catalog_key AS catalogKey, semester, sort_order AS sortOrder,
            code, title, core_requirement AS coreRequirement,
            credit_hours AS creditHours, is_lab AS isLab, catalog_note AS catalogNote
     FROM courses
     ORDER BY semester, sort_order`,
  );
  return rows.map(mapCourseRow);
}

const studentRegistrationColumns = `
  cr.id, cr.semester, cr.total_credits AS totalCredits, cr.status,
  cr.decision_note AS decisionNote,
  DATE_FORMAT(cr.submitted_at, '%Y-%m-%dT%H:%i:%s.%fZ') AS submittedAt,
  DATE_FORMAT(cr.decided_at, '%Y-%m-%dT%H:%i:%s.%fZ') AS decidedAt,
  d.code AS departmentCode, d.name AS departmentName
`;

const studentRegistrationItemColumns = `
  cri.registration_id AS registrationId,
  c.id AS courseId, c.catalog_key AS catalogKey, c.semester AS catalogSemester,
  c.code, c.title, c.core_requirement AS coreRequirement,
  cri.credit_hours AS creditHours, c.is_lab AS isLab
`;

export async function listStudentRegistrations(database, profileId) {
  const [headers] = await database.execute(
    `SELECT ${studentRegistrationColumns}
     FROM course_registrations cr
     JOIN departments d ON d.id = cr.department_id
     WHERE cr.student_user_id = ?
     ORDER BY cr.semester ASC, cr.id DESC`,
    [profileId],
  );
  if (headers.length === 0) return [];
  const [items] = await database.execute(
    `SELECT ${studentRegistrationItemColumns}
     FROM course_registration_items cri
     JOIN courses c ON c.id = cri.course_id
     JOIN course_registrations cr ON cr.id = cri.registration_id
     WHERE cr.student_user_id = ?
     ORDER BY c.semester, c.sort_order`,
    [profileId],
  );
  return groupRegistrations(headers, items, false);
}

export async function findStudentRegistration(database, profileId, registrationId) {
  const [headers] = await database.execute(
    `SELECT ${studentRegistrationColumns}
     FROM course_registrations cr
     JOIN departments d ON d.id = cr.department_id
     WHERE cr.student_user_id = ? AND cr.id = ?`,
    [profileId, registrationId],
  );
  if (headers.length === 0) return null;
  const [items] = await database.execute(
    `SELECT ${studentRegistrationItemColumns}
     FROM course_registration_items cri
     JOIN courses c ON c.id = cri.course_id
     JOIN course_registrations cr ON cr.id = cri.registration_id
     WHERE cr.student_user_id = ? AND cr.id = ?
     ORDER BY c.semester, c.sort_order`,
    [profileId, registrationId],
  );
  return groupRegistrations(headers, items, false)[0] ?? null;
}

export async function createStudentRegistration(pool, { id: sessionId, context }, { semester, courseIds }) {
  const { profileId } = context;
  if (new Set(courseIds).size !== courseIds.length) {
    throw new ApiError('DUPLICATE_COURSE_SELECTION');
  }

  return inTransaction(pool, async (connection) => {
    await lockContextWithPermission(connection, sessionId, profileId, 'student', 'student:courses:register');

    // Serialize all concurrent course registration changes for this student.
    const [[academicProfile]] = await connection.execute(
      'SELECT department_id AS departmentId FROM student_academic_profiles WHERE user_id = ? FOR UPDATE',
      [profileId],
    );
    if (!academicProfile) throw new ApiError('ACCESS_DENIED');

    const placeholders = courseIds.map(() => '?').join(', ');
    const [selectedCourses] = await connection.execute(
      `SELECT id, credit_hours AS creditHours
       FROM courses
       WHERE id IN (${placeholders})
       FOR SHARE`,
      courseIds,
    );
    if (selectedCourses.length !== courseIds.length) {
      throw new ApiError('INVALID_INPUT');
    }
    if (selectedCourses.some((course) => course.creditHours === null)) {
      throw new ApiError('UNSPECIFIED_COURSE_CREDITS');
    }

    const requestedCredits = selectedCourses.reduce((sum, course) => sum + Number(course.creditHours), 0);
    if (requestedCredits < 1 || requestedCredits > MAX_SEMESTER_CREDITS) {
      throw new ApiError('CREDIT_LIMIT_EXCEEDED');
    }

    const [[semesterTotals]] = await connection.execute(
      `SELECT COALESCE(SUM(total_credits), 0) AS committedCredits
       FROM course_registrations
       WHERE student_user_id = ? AND semester = ? AND status IN ('pending', 'approved')
       FOR UPDATE`,
      [profileId, semester],
    );
    if (Number(semesterTotals.committedCredits) + requestedCredits > MAX_SEMESTER_CREDITS) {
      throw new ApiError('CREDIT_LIMIT_EXCEEDED');
    }

    const [activeConflicts] = await connection.execute(
      `SELECT course_id AS courseId
       FROM course_registration_items
       WHERE student_user_id = ? AND active_lock = 1 AND course_id IN (${placeholders})
       FOR UPDATE`,
      [profileId, ...courseIds],
    );
    if (activeConflicts.length > 0) {
      throw new ApiError('DUPLICATE_COURSE_SELECTION');
    }

    let registrationId;
    try {
      const [regResult] = await connection.execute(
        `INSERT INTO course_registrations
          (student_user_id, department_id, semester, total_credits, status, submitted_at)
         VALUES (?, ?, ?, ?, 'pending', UTC_TIMESTAMP(6))`,
        [profileId, academicProfile.departmentId, semester, requestedCredits],
      );
      registrationId = regResult.insertId;

      for (const course of selectedCourses) {
        await connection.execute(
          `INSERT INTO course_registration_items
            (registration_id, student_user_id, course_id, credit_hours, active_lock)
           VALUES (?, ?, ?, ?, 1)`,
          [registrationId, profileId, course.id, course.creditHours],
        );
      }
    } catch (error) {
      if (error?.code === 'ER_DUP_ENTRY') throw new ApiError('DUPLICATE_COURSE_SELECTION');
      if (error?.code === 'ER_CHECK_CONSTRAINT_VIOLATED') throw new ApiError('CREDIT_LIMIT_EXCEEDED');
      throw error;
    }

    await ensureSessionUnexpired(connection, sessionId);
    return findStudentRegistration(connection, profileId, registrationId);
  });
}

export async function withdrawStudentRegistration(pool, { id: sessionId, context }, registrationId) {
  const { profileId } = context;
  await inTransaction(pool, async (connection) => {
    await lockContextWithPermission(connection, sessionId, profileId, 'student', 'student:courses:register');

    const [[academicProfile]] = await connection.execute(
      'SELECT department_id AS departmentId FROM student_academic_profiles WHERE user_id = ? FOR UPDATE',
      [profileId],
    );
    if (!academicProfile) throw new ApiError('ACCESS_DENIED');

    const [[registration]] = await connection.execute(
      `SELECT id, student_user_id AS studentUserId, status
       FROM course_registrations
       WHERE id = ? FOR UPDATE`,
      [registrationId],
    );
    if (!registration || Number(registration.studentUserId) !== profileId) {
      throw new ApiError('NOT_FOUND');
    }
    if (registration.status !== 'pending') {
      throw new ApiError('REGISTRATION_CONFLICT');
    }

    const [del] = await connection.execute(
      `DELETE FROM course_registrations
       WHERE id = ? AND student_user_id = ? AND status = 'pending'
         AND EXISTS (SELECT 1 FROM auth_sessions WHERE id = ? AND expires_at > UTC_TIMESTAMP(6))`,
      [registrationId, profileId, sessionId],
    );
    if (del.affectedRows !== 1) {
      await ensureSessionUnexpired(connection, sessionId);
      throw new ApiError('REGISTRATION_CONFLICT');
    }
  });
}

const staffRegistrationColumns = `
  cr.id, cr.semester, cr.total_credits AS totalCredits, cr.status,
  cr.decision_note AS decisionNote,
  DATE_FORMAT(cr.submitted_at, '%Y-%m-%dT%H:%i:%s.%fZ') AS submittedAt,
  DATE_FORMAT(cr.decided_at, '%Y-%m-%dT%H:%i:%s.%fZ') AS decidedAt,
  stu.id AS studentProfileId, stu.display_name AS studentDisplayName,
  d.code AS departmentCode, d.name AS departmentName,
  decider.display_name AS decidedByName
`;

const staffRegistrationFrom = `
  FROM user_profiles u
  JOIN staff_assignments a ON a.user_id = u.id AND a.role_id = u.role_id
  JOIN course_registrations cr ON cr.department_id = a.department_id
  JOIN user_profiles stu ON stu.id = cr.student_user_id
  JOIN departments d ON d.id = cr.department_id
  LEFT JOIN user_profiles decider ON decider.id = cr.decided_by_user_id
`;

export async function listStaffRegistrations(database, profileId) {
  const [headers] = await database.execute(
    `SELECT ${staffRegistrationColumns}
     ${staffRegistrationFrom}
     WHERE u.id = ?
     ORDER BY CASE cr.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, cr.id DESC`,
    [profileId],
  );
  if (headers.length === 0) return [];
  const [items] = await database.execute(
    `SELECT ${studentRegistrationItemColumns}
     FROM user_profiles u
     JOIN staff_assignments a ON a.user_id = u.id AND a.role_id = u.role_id
     JOIN course_registrations cr ON cr.department_id = a.department_id
     JOIN course_registration_items cri ON cri.registration_id = cr.id
     JOIN courses c ON c.id = cri.course_id
     WHERE u.id = ?
     ORDER BY c.semester, c.sort_order`,
    [profileId],
  );
  return groupRegistrations(headers, items, true);
}

export async function findStaffRegistration(database, profileId, registrationId) {
  const [headers] = await database.execute(
    `SELECT ${staffRegistrationColumns}
     ${staffRegistrationFrom}
     WHERE u.id = ? AND cr.id = ?`,
    [profileId, registrationId],
  );
  if (headers.length === 0) return null;
  const [items] = await database.execute(
    `SELECT ${studentRegistrationItemColumns}
     FROM user_profiles u
     JOIN staff_assignments a ON a.user_id = u.id AND a.role_id = u.role_id
     JOIN course_registrations cr ON cr.department_id = a.department_id
     JOIN course_registration_items cri ON cri.registration_id = cr.id
     JOIN courses c ON c.id = cri.course_id
     WHERE u.id = ? AND cr.id = ?
     ORDER BY c.semester, c.sort_order`,
    [profileId, registrationId],
  );
  return groupRegistrations(headers, items, true)[0] ?? null;
}

export async function decideStaffRegistration(pool, { id: sessionId, context }, registrationId, { decision, note }) {
  const { profileId } = context;
  const normalizedNote = note.trim() || null;

  return inTransaction(pool, async (connection) => {
    const profile = await lockContextWithPermission(
      connection, sessionId, profileId, 'staff', 'staff:registrations:review',
    );

    const [[target]] = await connection.execute(
      'SELECT student_user_id AS studentUserId, department_id AS departmentId FROM course_registrations WHERE id = ?',
      [registrationId],
    );
    if (!target) throw new ApiError('NOT_FOUND');

    const [[assignment]] = await connection.execute(
      `SELECT department_id FROM staff_assignments
       WHERE user_id = ? AND role_id = ? AND department_id = ? FOR SHARE`,
      [profileId, profile.roleId, target.departmentId],
    );
    if (!assignment) throw new ApiError('NOT_FOUND');

    await connection.execute(
      'SELECT user_id FROM student_academic_profiles WHERE user_id = ? FOR UPDATE',
      [target.studentUserId],
    );

    const [[registration]] = await connection.execute(
      `SELECT id, student_user_id AS studentUserId, semester,
              total_credits AS totalCredits, status, decided_by_user_id AS decidedByUserId
       FROM course_registrations
       WHERE id = ? AND department_id = ? FOR UPDATE`,
      [registrationId, target.departmentId],
    );
    if (!registration) throw new ApiError('NOT_FOUND');

    if (registration.status !== 'pending') {
      await ensureSessionUnexpired(connection, sessionId);
      if (registration.status === decision && Number(registration.decidedByUserId) === profileId) {
        return findStaffRegistration(connection, profileId, registrationId);
      }
      throw new ApiError('REGISTRATION_CONFLICT');
    }

    if (decision === 'approved') {
      const [[semesterTotals]] = await connection.execute(
        `SELECT COALESCE(SUM(total_credits), 0) AS committedCredits
         FROM course_registrations
         WHERE student_user_id = ? AND semester = ? AND status IN ('pending', 'approved')
         FOR UPDATE`,
        [registration.studentUserId, registration.semester],
      );
      if (Number(semesterTotals.committedCredits) > MAX_SEMESTER_CREDITS) {
        throw new ApiError('CREDIT_LIMIT_EXCEEDED');
      }
    }

    const [update] = await connection.execute(
      `UPDATE course_registrations
       SET status = ?, decision_note = ?, decided_by_user_id = ?, decided_at = UTC_TIMESTAMP(6)
       WHERE id = ? AND status = 'pending' AND EXISTS (
         SELECT 1 FROM auth_sessions WHERE id = ? AND expires_at > UTC_TIMESTAMP(6)
       )`,
      [decision, normalizedNote, profileId, registrationId, sessionId],
    );
    if (update.affectedRows !== 1) {
      await ensureSessionUnexpired(connection, sessionId);
      throw new ApiError('REGISTRATION_CONFLICT');
    }

    if (decision === 'rejected') {
      await connection.execute(
        'UPDATE course_registration_items SET active_lock = NULL WHERE registration_id = ?',
        [registrationId],
      );
    }

    return findStaffRegistration(connection, profileId, registrationId);
  });
}
