import assert from 'node:assert/strict';
import { test } from 'node:test';
import { useRecordFixtures } from '../helpers/recordFixtures.js';

test('student list and detail require a session, the student grant, and record ownership', {
  skip: !process.env.TEST_DB_USER,
}, async (t) => {
  const { pool, request, sessionFor, records } = await useRecordFixtures(t);
  const path = '/api/student/records';
  assert.equal((await request(path)).status, 401);
  assert.equal((await request(`${path}/${records[0].id}`)).status, 401);
  const staff = await sessionFor('teacher');
  assert.equal((await request(path, staff)).status, 403);
  assert.equal((await request(`${path}/${records[0].id}`, staff)).status, 403);

  let artsStudent;
  for (const { department, ...owned } of records) {
    const student = await sessionFor(`student-${department}`);
    if (department === 'arts') artsStudent = student;
    const list = await request(path, student);
    assert.equal(list.status, 200);
    assert.equal(list.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await list.json(), [owned]);
    const detail = await request(`${path}/${owned.id}`, student);
    assert.equal(detail.status, 200);
    assert.deepEqual(await detail.json(), owned);
    const other = records.find((record) => record.id !== owned.id);
    const unowned = await request(`${path}/${other.id}`, student);
    const missing = await request(`${path}/4294967295`, student);
    assert.equal(unowned.status, 404);
    assert.equal(missing.status, 404);
    assert.deepEqual(await unowned.json(), await missing.json());
    for (const invalidId of ['0', '1.5', '4294967296', 'one', '%ZZ']) {
      assert.equal((await request(`${path}/${invalidId}`, student)).status, 400);
    }
  }

  await pool.execute('DELETE FROM student_records');
  assert.deepEqual(await (await request(path, artsStudent)).json(), []);
  await pool.execute('DELETE FROM role_permissions WHERE role_id = ?', [artsStudent.roleId]);
  assert.equal((await request(path, artsStudent)).status, 403);
});
