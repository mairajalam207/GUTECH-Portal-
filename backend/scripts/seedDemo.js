import { pathToFileURL } from 'node:url';
import { createFirebaseAdmin } from '../src/auth/firebaseAdmin.js';
import { isLoopback, readFirebaseConfig, readSetupDatabaseConfig } from '../src/config.js';
import { createDatabasePool } from '../src/db/pool.js';
import { bsCsCatalog } from '../seeds/courseCatalog.js';
import {
  demoAccounts,
  demoCourseRegistrations,
  demoDepartments,
  demoRecords,
  demoRoles,
  demoStudentAcademicProfiles,
} from '../seeds/demoFixtures.js';

export async function provisionDemoIdentities(auth, password) {
  if (!password || password.length < 12) {
    throw new Error('DEMO_ACCOUNT_PASSWORD must contain at least 12 characters.');
  }
  for (const account of demoAccounts) {
    // The stable UID links this identity to MySQL independently of seeding order.
    let user;
    try {
      user = await auth.getUser(account.uid);
    } catch (error) {
      if (error.code !== 'auth/user-not-found') throw error;
      user = await auth.createUser({
        uid: account.uid,
        email: account.email,
        displayName: account.displayName,
        password,
      });
    }
    if (user.email !== account.email) throw new Error('A demo UID is already associated with another email.');
  }
  return demoAccounts.map(({ uid }) => uid);
}

export async function seedDemoData(pool) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const roles = new Map();
    const departments = new Map();
    const profiles = new Map();

    for (const role of demoRoles) {
      await connection.execute(
        'INSERT INTO roles (code, audience) VALUES (?, ?) ON DUPLICATE KEY UPDATE id = id',
        [role.code, role.audience],
      );
      const [[row]] = await connection.execute('SELECT id, audience FROM roles WHERE code = ?', [role.code]);
      if (row.audience !== role.audience) throw new Error('A demo role has a different audience.');
      roles.set(role.code, row);
      for (const grant of role.grants) {
        await connection.execute(
          'INSERT INTO permissions (code) VALUES (?) ON DUPLICATE KEY UPDATE id = id', [grant],
        );
        await connection.execute(
          `INSERT INTO role_permissions (role_id, permission_id)
           SELECT ?, p.id FROM permissions p WHERE p.code = ?
           ON DUPLICATE KEY UPDATE permission_id = p.id`,
          [row.id, grant],
        );
      }
    }

    for (const { code, name } of demoDepartments) {
      await connection.execute(
        'INSERT INTO departments (code, name) VALUES (?, ?) ON DUPLICATE KEY UPDATE id = id', [code, name],
      );
      const [[{ id }]] = await connection.execute('SELECT id FROM departments WHERE code = ?', [code]);
      departments.set(code, id);
    }

    for (const { uid, role, status, department, displayName } of demoAccounts) {
      if (!role) continue;
      const { id: roleId, audience } = roles.get(role);
      await connection.execute(
        `INSERT INTO user_profiles (firebase_uid, role_id, status, display_name)
         VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE id = id`,
        [uid, roleId, status, displayName],
      );
      const [[profile]] = await connection.execute(
        'SELECT id, role_id, status FROM user_profiles WHERE firebase_uid = ?', [uid],
      );
      if (profile.role_id !== roleId || profile.status !== status) {
        throw new Error('A fictional profile has been modified. Use a fresh demo database to restore the baseline.');
      }
      profiles.set(uid, profile.id);
      if (department) {
        if (audience !== 'staff') throw new Error('Only staff can have demo department assignments.');
        await connection.execute(
          `INSERT INTO staff_assignments (user_id, role_id, department_id)
           VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE user_id = user_id`,
          [profile.id, roleId, departments.get(department)],
        );
      }
    }

    for (const { ownerUid, department, summary } of demoRecords) {
      const ownerId = profiles.get(ownerUid);
      const departmentId = departments.get(department);
      await connection.execute(
        `INSERT INTO student_records (owner_user_id, department_id, summary)
         SELECT ?, ?, ? WHERE NOT EXISTS (
           SELECT 1 FROM student_records WHERE owner_user_id = ? AND department_id = ? AND summary = ?
         )`,
        [ownerId, departmentId, summary, ownerId, departmentId, summary],
      );
    }

    const courseRowsByKey = new Map();
    for (const course of bsCsCatalog) {
      await connection.execute(
        `INSERT INTO courses
          (catalog_key, semester, sort_order, code, title, core_requirement, credit_hours, is_lab, catalog_note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           semester = VALUES(semester),
           sort_order = VALUES(sort_order),
           code = VALUES(code),
           title = VALUES(title),
           core_requirement = VALUES(core_requirement),
           credit_hours = VALUES(credit_hours),
           is_lab = VALUES(is_lab),
           catalog_note = VALUES(catalog_note)`,
        [
          course.catalogKey,
          course.semester,
          course.sortOrder,
          course.code,
          course.title,
          course.coreRequirement,
          course.creditHours,
          course.isLab ? 1 : 0,
          course.catalogNote,
        ],
      );
      const [[courseRow]] = await connection.execute(
        'SELECT id, credit_hours AS creditHours FROM courses WHERE catalog_key = ?',
        [course.catalogKey],
      );
      courseRowsByKey.set(course.catalogKey, courseRow);
    }

    for (const { uid, department, programName } of demoStudentAcademicProfiles) {
      const userId = profiles.get(uid);
      const departmentId = departments.get(department);
      if (!userId || !departmentId) continue;
      await connection.execute(
        `INSERT INTO student_academic_profiles (user_id, department_id, program_name)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE
           department_id = VALUES(department_id),
           program_name = VALUES(program_name)`,
        [userId, departmentId, programName],
      );
    }

    for (const sample of demoCourseRegistrations) {
      const studentId = profiles.get(sample.ownerUid);
      if (!studentId) continue;
      const [[existing]] = await connection.execute(
        'SELECT id FROM course_registrations WHERE student_user_id = ? LIMIT 1',
        [studentId],
      );
      if (existing) continue;
      const [[acad]] = await connection.execute(
        'SELECT department_id AS departmentId FROM student_academic_profiles WHERE user_id = ?',
        [studentId],
      );
      if (!acad) continue;
      const selected = sample.courseKeys.map((key) => courseRowsByKey.get(key)).filter(Boolean);
      const totalCredits = selected.reduce((sum, item) => sum + Number(item.creditHours || 0), 0);
      if (!selected.length || totalCredits < 1 || totalCredits > 18) continue;
      const [regResult] = await connection.execute(
        `INSERT INTO course_registrations (student_user_id, department_id, semester, total_credits, status, submitted_at)
         VALUES (?, ?, ?, ?, 'pending', UTC_TIMESTAMP(6))`,
        [studentId, acad.departmentId, sample.semester, totalCredits],
      );
      for (const course of selected) {
        await connection.execute(
          `INSERT INTO course_registration_items (registration_id, student_user_id, course_id, credit_hours, active_lock)
           VALUES (?, ?, ?, ?, 1)`,
          [regResult.insertId, studentId, course.id, course.creditHours],
        );
      }
    }

    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  let pool;
  let firebase;
  try {
    const firebaseConfig = readFirebaseConfig(process.env, process.env.NODE_ENV || 'development');
    const database = readSetupDatabaseConfig();
    if (!firebaseConfig.emulatorHost || !isLoopback(database.host)
      || !/^gu_tech_(demo|test)(_[a-z0-9]+)*$/.test(database.database)) {
      throw new Error('Demo seeding requires the local emulator and a disposable local database.');
    }
    pool = createDatabasePool(database);
    firebase = createFirebaseAdmin(firebaseConfig);
    await provisionDemoIdentities(firebase.auth, process.env.DEMO_ACCOUNT_PASSWORD);
    await seedDemoData(pool);
    console.info('Fictional Firebase accounts and MySQL fixtures are ready.');
  } catch (error) {
    console.error(`Demo seeding failed (${error.code ?? 'check the emulator, setup variables and database'}).`);
    process.exitCode = 1;
  } finally {
    await Promise.allSettled([pool?.end(), firebase?.close()]);
  }
}
