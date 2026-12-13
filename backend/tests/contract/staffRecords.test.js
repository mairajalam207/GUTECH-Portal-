import assert from 'node:assert/strict';
import { test } from 'node:test';
import { useRecordFixtures } from '../helpers/recordFixtures.js';
import { demoAccounts } from '../../seeds/demoFixtures.js';

const path = '/api/staff/records';

test('staff record access requires the current audience, grant, and assignment', {
  skip: !process.env.TEST_DB_USER,
}, async (t) => {
  const { pool, request, sessionFor, records } = await useRecordFixtures(t);
  const arts = records.find(({ department }) => department === 'arts');
  const reviewPath = (id) => `${path}/${id}/review`;
  const review = (id, options) => request(reviewPath(id), { method: 'PUT', ...options });
  assert.equal((await request(path)).status, 401);
  assert.equal((await request(`${path}/${arts.id}`)).status, 401);
  assert.equal((await review(arts.id)).status, 401);

  const student = await sessionFor('student-arts');
  assert.equal((await request(path, student)).status, 403);
  assert.equal((await request(`${path}/${arts.id}`, student)).status, 403);
  assert.equal((await review(arts.id, student)).status, 403);

  const staff = new Map();
  for (const account of demoAccounts.filter(({ role }) => role && role !== 'student')) {
    const caller = await sessionFor(account.uid.slice(5));
    staff.set(account.uid, caller);
    const allowed = records.filter(({ department }) => department === account.department);
    const list = await request(path, caller);
    assert.equal(list.status, 200);
    assert.equal(list.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await list.json(), allowed.map(({ department, ...record }) => record));
    for (const { department, ...record } of allowed) {
      const detail = await request(`${path}/${record.id}`, caller);
      assert.equal(detail.status, 200);
      assert.deepEqual(await detail.json(), record);
      if (account.role !== 'department_staff') assert.equal((await review(record.id, caller)).status, 403);
    }
    const outside = records.find(({ department }) => department !== account.department);
    const outOfScope = await request(`${path}/${outside.id}`, caller);
    const missing = await request(`${path}/4294967295`, caller);
    assert.equal(outOfScope.status, 404);
    assert.equal(missing.status, 404);
    assert.deepEqual(await outOfScope.json(), await missing.json());
    if (account.role === 'department_staff') {
      const outsideReview = await review(outside.id, caller);
      const missingReview = await review(4294967295, caller);
      assert.equal(outsideReview.status, 404);
      assert.equal(missingReview.status, 404);
      assert.deepEqual(await outsideReview.json(), await missingReview.json());
    }
  }

  const reviewer = staff.get('demo-department-arts');
  assert.equal((await review(arts.id, { ...reviewer, origin: 'https://elsewhere.example.test' })).status, 403);
  assert.equal((await review(arts.id, { ...reviewer, origin: null })).status, 403);
  assert.equal((await review(arts.id, { ...reviewer, body: {} })).status, 400);
  assert.equal((await review(0, reviewer)).status, 400);
  assert.equal((await request(`${path}/4294967296`, reviewer)).status, 400);

  const [profilesBefore] = await pool.execute('SELECT id, role_id, status FROM user_profiles ORDER BY id');
  const [assignmentsBefore] = await pool.execute('SELECT * FROM staff_assignments ORDER BY user_id, department_id');
  const [grantsBefore] = await pool.execute('SELECT * FROM role_permissions ORDER BY role_id, permission_id');
  const privilegeFields = {
    role: 'system_administrator', departmentId: 2, permissions: ['staff:records:review'],
    ownerId: 1, reviewedBy: 1,
  };
  for (const caller of [student, reviewer, staff.get('demo-administrator')]) {
    assert.equal((await request('/api/me', { ...caller, method: 'PATCH', body: privilegeFields })).status, 404);
  }
  assert.equal((await review(arts.id, { ...reviewer, body: privilegeFields })).status, 400);
  assert.equal((await request(`${reviewPath(arts.id)}?role=system_administrator`, {
    ...reviewer, method: 'PUT',
  })).status, 400);
  const [profilesAfter] = await pool.execute('SELECT id, role_id, status FROM user_profiles ORDER BY id');
  const [assignmentsAfter] = await pool.execute('SELECT * FROM staff_assignments ORDER BY user_id, department_id');
  const [grantsAfter] = await pool.execute('SELECT * FROM role_permissions ORDER BY role_id, permission_id');
  assert.deepEqual(profilesAfter, profilesBefore);
  assert.deepEqual(assignmentsAfter, assignmentsBefore);
  assert.deepEqual(grantsAfter, grantsBefore);
  const [beforeApproval] = await pool.execute('SELECT review_status, reviewed_by_user_id, reviewed_at FROM student_records');
  assert.ok(beforeApproval.every((record) => record.review_status === 'pending'
    && record.reviewed_by_user_id === null && record.reviewed_at === null));

  assert.equal((await review(arts.id, reviewer)).status, 204);
  const saved = await request(`${path}/${arts.id}`, reviewer);
  assert.equal(saved.status, 200);
  const { department, ...publicFields } = arts;
  assert.deepEqual(await saved.json(), { ...publicFields, reviewStatus: 'reviewed' });
});
