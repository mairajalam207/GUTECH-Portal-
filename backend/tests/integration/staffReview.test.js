import assert from 'node:assert/strict';
import { test } from 'node:test';
import { useRecordFixtures } from '../helpers/recordFixtures.js';
import { insertPortalSession } from '../helpers/fixtures.js';
import { transitionDemoAccess } from '../../seeds/accessTransitions.js';
import { reviewStaffRecord } from '../../src/db/staffRecords.js';

const dbRequired = { skip: !process.env.TEST_DB_USER };

test('staff access changes apply to existing sessions and fixture transitions revoke old sessions', dbRequired, async (t) => {
  const { pool, request, sessionFor, records } = await useRecordFixtures(t);
  const arts = records.find(({ department }) => department === 'arts');
  const path = `/api/staff/records/${arts.id}`;
  const reviewer = await sessionFor('department-arts');
  const teacher = await sessionFor('teacher');
  const chairperson = await sessionFor('chairperson');
  const submit = (caller) => request(`${path}/review`, { ...caller, method: 'PUT' });
  assert.equal((await request(path, reviewer)).status, 200);

  const [[grant]] = await pool.execute(
    "SELECT id FROM permissions WHERE code = 'staff:records:review'",
  );
  await pool.execute('DELETE FROM role_permissions WHERE role_id = ? AND permission_id = ?', [reviewer.roleId, grant.id]);
  assert.equal((await submit(reviewer)).status, 403);
  assert.equal((await request(path, reviewer)).status, 200);
  await pool.execute('INSERT INTO role_permissions VALUES (?, ?)', [reviewer.roleId, grant.id]);
  const [[readGrant]] = await pool.execute(
    "SELECT id FROM permissions WHERE code = 'staff:records:read'",
  );
  await pool.execute('DELETE FROM role_permissions WHERE role_id = ? AND permission_id = ?', [reviewer.roleId, readGrant.id]);
  assert.equal((await request(path, reviewer)).status, 403);
  assert.equal((await request('/api/staff/records', reviewer)).status, 403);
  await pool.execute('INSERT INTO role_permissions VALUES (?, ?)', [reviewer.roleId, readGrant.id]);
  await pool.execute('DELETE FROM staff_assignments WHERE user_id = ?', [reviewer.userId]);
  assert.deepEqual(await (await request('/api/staff/records', reviewer)).json(), []);
  assert.equal((await request(path, reviewer)).status, 404);
  assert.equal((await submit(reviewer)).status, 404);

  await transitionDemoAccess(pool, 'demo-teacher', { role: 'student' });
  await transitionDemoAccess(pool, 'demo-chairperson', { disable: true });
  assert.equal((await request(path, teacher)).status, 401);
  assert.equal((await request('/api/me', chairperson)).status, 401);
  for (const [caller, role, status] of [[teacher, 'student', 'active'], [chairperson, 'chairperson', 'disabled']]) {
    const [[profile]] = await pool.execute(
      `SELECT r.code, u.status, s.revoked_at AS revokedAt,
        (SELECT COUNT(*) FROM staff_assignments WHERE user_id = u.id) AS assignments
       FROM user_profiles u JOIN roles r ON r.id = u.role_id JOIN auth_sessions s ON s.user_id = u.id
       WHERE u.id = ?`, [caller.userId],
    );
    assert.equal(profile.code, role);
    assert.equal(profile.status, status);
    assert.equal(Number(profile.assignments), 0);
    assert.ok(profile.revokedAt);
  }
  assert.equal((await request('/api/me', reviewer)).status, 200);
  const [[record]] = await pool.execute('SELECT review_status FROM student_records WHERE id = ?', [arts.id]);
  assert.equal(record.review_status, 'pending');
});

test('concurrent review decisions persist once and retries preserve the original reviewer and timestamp', dbRequired, async (t) => {
  const { pool, request, sessionFor, records } = await useRecordFixtures(t);
  const { id } = records.find(({ department }) => department === 'arts');
  const reviewer = await sessionFor('department-arts');
  const otherReviewer = await sessionFor('department-science');
  await pool.execute(
    `INSERT INTO staff_assignments (user_id, role_id, department_id)
     SELECT ?, ?, id FROM departments WHERE code = 'arts'`,
    [otherReviewer.userId, otherReviewer.roleId],
  );
  const submit = (caller) => request(`/api/staff/records/${id}/review`, { ...caller, method: 'PUT' });
  const response = await Promise.all([submit(reviewer), submit(otherReviewer)]);
  assert.deepEqual(response.map(({ status }) => status).sort(), [204, 409]);
  const winner = response[0].status === 204 ? reviewer : otherReviewer;
  const loser = winner === reviewer ? otherReviewer : reviewer;
  const loadSaved = async () => {
    const [[record]] = await pool.execute(
      'SELECT review_status, reviewed_by_user_id, reviewed_at FROM student_records WHERE id = ?', [id],
    );
    return record;
  };
  const saved = await loadSaved();
  assert.equal(saved.review_status, 'reviewed');
  assert.equal(saved.reviewed_by_user_id, winner.userId);
  assert.ok(saved.reviewed_at);
  assert.equal((await submit(winner)).status, 204);
  assert.equal((await submit(loser)).status, 409);
  assert.deepEqual(await loadSaved(), saved);

  await pool.execute('DELETE FROM staff_assignments WHERE user_id = ?', [winner.userId]);
  assert.equal((await submit(winner)).status, 404);
  const { secret } = await insertPortalSession(pool, {
    userId: loser.userId, now: new Date(Date.now() - 120_000),
  });
  assert.equal((await submit({ cookie: `gu_tech_session=${secret}` })).status, 401);
  assert.deepEqual(await loadSaved(), saved);
});

test('review transaction checks expiry even with a previously authorized context', dbRequired, async (t) => {
  const { pool, sessionFor, records } = await useRecordFixtures(t);
  const reviewer = await sessionFor('department-arts');
  const { id } = records.find(({ department }) => department === 'arts');
  await pool.execute(
    `UPDATE auth_sessions SET created_at = UTC_TIMESTAMP(6) - INTERVAL 2 MINUTE,
     expires_at = UTC_TIMESTAMP(6) - INTERVAL 1 MINUTE WHERE id = ?`,
    [reviewer.sessionId],
  );
  await assert.rejects(
    reviewStaffRecord(pool, { id: reviewer.sessionId, context: { profileId: reviewer.userId } }, id),
    { code: 'SESSION_EXPIRED' },
  );
  const [[record]] = await pool.execute('SELECT review_status FROM student_records WHERE id = ?', [id]);
  assert.equal(record.review_status, 'pending');
});
