import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { readFirebaseConfig } from '../../src/config.js';
import { createFirebaseAdmin } from '../../src/auth/firebaseAdmin.js';
import { migrate } from '../../scripts/migrate.js';
import { provisionDemoIdentities, seedDemoData } from '../../scripts/seedDemo.js';
import { demoAccounts, demoRoles } from '../../seeds/demoFixtures.js';
import { insertPortalSession, useTestDatabase } from '../helpers/fixtures.js';

const runDatabase = process.env.TEST_DB_USER || process.env.npm_lifecycle_event === 'test:integration';

test('migrations and fictional fixtures replay without duplicating access data', { skip: !runDatabase }, async (t) => {
  const pool = await useTestDatabase(t);
  await migrate(pool);
  await seedDemoData(pool);
  await seedDemoData(pool);

  const [migrations] = await pool.query('SELECT name FROM schema_migrations ORDER BY name');
  assert.deepEqual(migrations.map(({ name }) => name),
    [
      '001_access.sql',
      '002_demo_records.sql',
      '003_auth_sessions.sql',
      '004_student_profile_photos.sql',
      '005_course_registration.sql',
    ]);

  const [roles] = await pool.query('SELECT code, audience FROM roles');
  assert.deepEqual(new Map(roles.map(({ code, audience }) => [code, audience])),
    new Map(demoRoles.map(({ code, audience }) => [code, audience])));

  const [grants] = await pool.query(`
    SELECT r.code AS role, p.code AS permission FROM role_permissions rp
    JOIN roles r ON r.id = rp.role_id JOIN permissions p ON p.id = rp.permission_id
  `);
  assert.deepEqual(grants.map(({ role, permission }) => `${role}/${permission}`).sort(),
    demoRoles.flatMap(({ code, grants }) => grants.map((grant) => `${code}/${grant}`)).sort());

  const [profiles] = await pool.query('SELECT firebase_uid, role_id, status, id FROM user_profiles');
  assert.equal(profiles.length, demoAccounts.filter(({ role }) => role).length);
  const [assignments] = await pool.query(`
    SELECT p.firebase_uid, d.code FROM staff_assignments sa
    JOIN user_profiles p ON p.id = sa.user_id JOIN departments d ON d.id = sa.department_id
  `);
  assert.deepEqual(new Map(assignments.map(({ firebase_uid, code }) => [firebase_uid, code])),
    new Map(demoAccounts.filter(({ department }) => department)
      .map(({ uid, department }) => [uid, department])));

  const [records] = await pool.query(`
    SELECT p.firebase_uid, sr.review_status FROM student_records sr
    JOIN user_profiles p ON p.id = sr.owner_user_id ORDER BY p.firebase_uid
  `);
  assert.deepEqual(records, [
    { firebase_uid: 'demo-student-arts', review_status: 'pending' },
    { firebase_uid: 'demo-student-science', review_status: 'pending' },
  ]);
  assert.equal(profiles.find(({ firebase_uid }) => firebase_uid === 'demo-disabled').status, 'disabled');

  const [courses] = await pool.query('SELECT catalog_key, credit_hours FROM courses');
  assert.equal(courses.length, 60);
  const byKey = new Map(courses.map((row) => [row.catalog_key, row.credit_hours]));
  assert.equal(byKey.get('sem1-md101'), null);
  assert.equal(byKey.get('sem2-md102-internship'), null);
  assert.equal(byKey.get('sem2-md102-deficiency'), null);

  const [acadProfiles] = await pool.query(`
    SELECT u.firebase_uid, d.code AS departmentCode
    FROM student_academic_profiles sap
    JOIN user_profiles u ON u.id = sap.user_id
    JOIN departments d ON d.id = sap.department_id
  `);
  assert.deepEqual(
    new Map(acadProfiles.map(({ firebase_uid, departmentCode }) => [firebase_uid, departmentCode])),
    new Map([
      ['demo-student-arts', 'arts'],
      ['demo-student-science', 'science'],
      ['demo-disabled', 'arts'],
    ]),
  );

  const [seededRegs] = await pool.query(`
    SELECT u.firebase_uid, cr.semester, cr.total_credits, cr.status
    FROM course_registrations cr
    JOIN user_profiles u ON u.id = cr.student_user_id
  `);
  assert.deepEqual(seededRegs, [
    { firebase_uid: 'demo-student-arts', semester: 1, total_credits: 7, status: 'pending' },
  ]);

  const isolatedPool = await useTestDatabase(t);
  const [[{ total }]] = await isolatedPool.query('SELECT COUNT(*) AS total FROM user_profiles');
  assert.equal(Number(total), 0);
});

test('MySQL enforces profile, assignment, review, and session invariants', { skip: !runDatabase }, async (t) => {
  const pool = await useTestDatabase(t);
  await seedDemoData(pool);
  const [[student]] = await pool.execute('SELECT id, role_id FROM user_profiles WHERE firebase_uid = ?', ['demo-student-arts']);
  const [[teacher]] = await pool.execute('SELECT id, role_id FROM user_profiles WHERE firebase_uid = ?', ['demo-teacher']);
  const [[department]] = await pool.execute('SELECT id FROM departments WHERE code = ?', ['arts']);

  await assert.rejects(pool.execute(
    'INSERT INTO user_profiles (firebase_uid, role_id, display_name) VALUES (?, ?, ?)',
    ['demo-student-arts', student.role_id, 'Demo Duplicate'],
  ), { code: 'ER_DUP_ENTRY' });
  await pool.execute(
    'INSERT INTO user_profiles (firebase_uid, role_id, display_name) VALUES (?, ?, ?)',
    ['Demo-student-arts', student.role_id, 'Demo Case Check'],
  );
  await assert.rejects(pool.execute(
    'INSERT INTO staff_assignments (user_id, role_id, department_id) VALUES (?, ?, ?)',
    [student.id, teacher.role_id, department.id],
  ), { code: 'ER_NO_REFERENCED_ROW_2' });
  await assert.rejects(pool.execute(
    'UPDATE student_records SET review_status = ? WHERE owner_user_id = ?', ['reviewed', student.id],
  ), { code: 'ER_CHECK_CONSTRAINT_VIOLATED' });
  await assert.rejects(pool.execute(
    `INSERT INTO student_profile_photos (user_id, mime_type, byte_size, image_data, updated_at)
     VALUES (?, 'image/gif', 16, 0x47494638, UTC_TIMESTAMP(6))`, [student.id],
  ), { code: 'ER_CHECK_CONSTRAINT_VIOLATED' });
  await assert.rejects(pool.execute(
    `INSERT INTO student_profile_photos (user_id, mime_type, byte_size, image_data, updated_at)
     VALUES (?, 'image/png', 0, '', UTC_TIMESTAMP(6))`, [student.id],
  ), { code: 'ER_CHECK_CONSTRAINT_VIOLATED' });
  await assert.rejects(pool.execute(
    `INSERT INTO student_profile_photos (user_id, mime_type, byte_size, image_data, updated_at)
     VALUES (999999, 'image/png', 8, 0x89504e470d0a1a0a, UTC_TIMESTAMP(6))`,
  ), { code: 'ER_NO_REFERENCED_ROW_2' });

  await assert.rejects(pool.execute(
    `INSERT INTO course_registrations (student_user_id, department_id, semester, total_credits, status, submitted_at)
     VALUES (?, ?, 4, 19, 'pending', UTC_TIMESTAMP(6))`,
    [student.id, department.id],
  ), { code: 'ER_CHECK_CONSTRAINT_VIOLATED' });
  await assert.rejects(pool.execute(
    `INSERT INTO course_registrations (student_user_id, department_id, semester, total_credits, status, submitted_at)
     VALUES (?, ?, 4, 18, 'approved', UTC_TIMESTAMP(6))`,
    [student.id, department.id],
  ), { code: 'ER_CHECK_CONSTRAINT_VIOLATED' });

  const session = await insertPortalSession(pool, { userId: student.id });
  await assert.rejects(insertPortalSession(pool, {
    userId: student.id, firebaseAuthTime: session.firebaseAuthTime,
  }), { code: 'ER_DUP_ENTRY' });
  await assert.rejects(insertPortalSession(pool, {
    userId: student.id, firebaseAuthTime: session.firebaseAuthTime + 1, secret: session.secret,
  }), { code: 'ER_DUP_ENTRY' });
});

test('Firebase provisioning is repeatable and isolated by emulator project', {
  skip: !process.env.TEST_FIREBASE_AUTH_EMULATOR_HOST,
}, async (t) => {
  const projectId = `demo-test-${randomBytes(5).toString('hex')}`;
  const host = process.env.TEST_FIREBASE_AUTH_EMULATOR_HOST;
  const firebase = readFirebaseConfig({
    FIREBASE_PROJECT_ID: projectId,
    FIREBASE_AUTH_EMULATOR_HOST: host,
  }, 'test');
  const previousHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  process.env.FIREBASE_AUTH_EMULATOR_HOST = host;
  t.after(() => {
    if (previousHost === undefined) delete process.env.FIREBASE_AUTH_EMULATOR_HOST;
    else process.env.FIREBASE_AUTH_EMULATOR_HOST = previousHost;
  });
  const { auth, close } = createFirebaseAdmin(firebase);
  const other = createFirebaseAdmin({ ...firebase, projectId: `${projectId}-other` });
  t.after(async () => {
    try {
      for (const { uid } of demoAccounts) {
        await auth.deleteUser(uid);
      }
    } finally {
      await Promise.all([close(), other.close()]);
    }
  });

  const password = randomBytes(24).toString('base64url');
  const first = await provisionDemoIdentities(auth, password);
  const second = await provisionDemoIdentities(auth, password);
  assert.deepEqual(first, demoAccounts.map(({ uid }) => uid));
  assert.deepEqual(second, first);
  assert.equal((await auth.getUserByEmail(demoAccounts[0].email)).uid, demoAccounts[0].uid);
  await assert.rejects(other.auth.getUser(demoAccounts[0].uid), { code: 'auth/user-not-found' });
});
