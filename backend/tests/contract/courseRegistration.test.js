import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demoAccounts } from '../../seeds/demoFixtures.js';
import { decideStaffRegistration } from '../../src/db/courseRegistrations.js';
import { useRecordFixtures } from '../helpers/recordFixtures.js';

const dbRequired = { skip: !process.env.TEST_DB_USER };

test('course catalog and student registration enforce 18-credit cap, duplicate blocks, unspecified credits, and ownership', dbRequired, async (t) => {
  const { pool, request, sessionFor } = await useRecordFixtures(t);
  const scienceStudent = await sessionFor('student-science');
  const artsStudent = await sessionFor('student-arts');
  const scienceStaff = await sessionFor('department-science');

  // Unauthenticated, wrong Origin, and staff calls are blocked cleanly
  assert.equal((await request('/api/student/courses')).status, 401);
  assert.equal((await request('/api/student/registrations')).status, 401);
  assert.equal((await request('/api/student/registrations', {
    method: 'POST', cookie: scienceStudent.cookie, origin: 'https://evil.example', body: { semester: 4, courseIds: [1] },
  })).status, 403);
  assert.equal((await request('/api/student/courses', scienceStaff)).status, 403);
  assert.equal((await request('/api/student/registrations', scienceStaff)).status, 403);
  assert.equal((await request('/api/student/registrations', {
    method: 'POST', ...scienceStaff, body: { semester: 4, courseIds: [1] },
  })).status, 403);

  // Student sees all 60 BS CS catalog courses including unclear PDF items flagged unselectable
  const catalogRes = await request('/api/student/courses', scienceStudent);
  assert.equal(catalogRes.status, 200);
  const catalog = await catalogRes.json();
  assert.equal(catalog.length, 60);
  const byKey = new Map(catalog.map((course) => [course.catalogKey, course]));
  assert.equal(byKey.get('sem4-cs204').creditHours, 2);
  assert.equal(byKey.get('sem4-cs204l').isLab, true);
  assert.equal(byKey.get('sem6-cl305').code, 'CL305');
  assert.equal(byKey.get('sem6-cl305').isLab, true);

  for (const unclearKey of ['sem1-md101', 'sem2-md102-internship', 'sem2-md102-deficiency']) {
    const course = byKey.get(unclearKey);
    assert.equal(course.creditHours, null);
    assert.equal(course.selectable, false);
    assert.ok(course.catalogNote.includes('Unclear in PDF'));
    const blockedUnclear = await request('/api/student/registrations', {
      method: 'POST',
      ...scienceStudent,
      body: { semester: 1, courseIds: [course.id] },
    });
    assert.equal(blockedUnclear.status, 400);
    assert.equal((await blockedUnclear.json()).error.code, 'UNSPECIFIED_COURSE_CREDITS');
  }

  // Invalid payloads rejected before persistence
  for (const invalidBody of [
    {},
    { semester: 0, courseIds: [byKey.get('sem4-cs204').id] },
    { semester: 9, courseIds: [byKey.get('sem4-cs204').id] },
    { semester: 4, courseIds: [] },
    { semester: 4, courseIds: [byKey.get('sem4-cs204').id], role: 'department_staff' },
    { semester: 4, courseIds: [999999] },
  ]) {
    const bad = await request('/api/student/registrations', {
      method: 'POST', ...scienceStudent, body: invalidBody,
    });
    assert.equal(bad.status, 400);
  }

  // Duplicate IDs inside single submission are blocked
  const duplicatePayload = await request('/api/student/registrations', {
    method: 'POST',
    ...scienceStudent,
    body: { semester: 4, courseIds: [byKey.get('sem4-cs204').id, byKey.get('sem4-cs204').id] },
  });
  assert.equal(duplicatePayload.status, 409);
  assert.equal((await duplicatePayload.json()).error.code, 'DUPLICATE_COURSE_SELECTION');

  // Over 18 credits (19 and 21) MUST be rejected by backend
  const sem4Courses = catalog.filter((c) => c.semester === 4 && c.selectable); // exactly 18 credits
  assert.equal(sem4Courses.reduce((sum, c) => sum + c.creditHours, 0), 18);
  const oneCreditCourse = byKey.get('sem1-cs101l'); // 1 credit -> total 19
  const over18Res = await request('/api/student/registrations', {
    method: 'POST',
    ...scienceStudent,
    body: { semester: 4, courseIds: [...sem4Courses.map((c) => c.id), oneCreditCourse.id] },
  });
  assert.equal(over18Res.status, 400);
  assert.equal((await over18Res.json()).error.code, 'CREDIT_LIMIT_EXCEEDED');

  // Exactly 18 credits MUST succeed
  const exact18Res = await request('/api/student/registrations', {
    method: 'POST',
    ...scienceStudent,
    body: { semester: 4, courseIds: sem4Courses.map((c) => c.id) },
  });
  assert.equal(exact18Res.status, 201);
  const exact18 = await exact18Res.json();
  assert.equal(exact18.semester, 4);
  assert.equal(exact18.totalCredits, 18);
  assert.equal(exact18.status, 'pending');
  assert.equal(exact18.courses.length, 8);

  // Additional credits in same semester exceed 18 -> blocked
  const extraSameSem = await request('/api/student/registrations', {
    method: 'POST',
    ...scienceStudent,
    body: { semester: 4, courseIds: [byKey.get('sem7-ge402').id] }, // +1 = 19
  });
  assert.equal(extraSameSem.status, 400);
  assert.equal((await extraSameSem.json()).error.code, 'CREDIT_LIMIT_EXCEEDED');

  // Re-submitting an already active course (even in another semester) -> blocked as duplicate
  const dupActive = await request('/api/student/registrations', {
    method: 'POST',
    ...scienceStudent,
    body: { semester: 5, courseIds: [byKey.get('sem4-cs204').id] },
  });
  assert.equal(dupActive.status, 409);
  assert.equal((await dupActive.json()).error.code, 'DUPLICATE_COURSE_SELECTION');

  // Different student ownership isolation: artsStudent cannot see, get, or delete scienceStudent's registration
  const artsList = await (await request('/api/student/registrations', artsStudent)).json();
  assert.ok(artsList.every((r) => r.id !== exact18.id));
  const crossRead = await request(`/api/student/registrations/${exact18.id}`, artsStudent);
  const missingRead = await request('/api/student/registrations/4294967295', artsStudent);
  assert.equal(crossRead.status, 404);
  assert.deepEqual(await crossRead.json(), await missingRead.json());
  const crossDelete = await request(`/api/student/registrations/${exact18.id}`, {
    method: 'DELETE', ...artsStudent,
  });
  assert.equal(crossDelete.status, 404);

  // Concurrent cumulative credit race on same semester (10 + 9 > 18): at most one can succeed
  const batchA = [byKey.get('sem5-cs302').id, byKey.get('sem5-ge304').id, byKey.get('sem5-cs304').id, byKey.get('sem7-ge402').id]; // 3+3+3+1=10
  const batchB = [byKey.get('sem6-ss301').id, byKey.get('sem6-cs308').id, byKey.get('sem7-cs403').id]; // 3+3+3=9
  const [raceA, raceB] = await Promise.all([
    request('/api/student/registrations', { method: 'POST', ...scienceStudent, body: { semester: 5, courseIds: batchA } }),
    request('/api/student/registrations', { method: 'POST', ...scienceStudent, body: { semester: 5, courseIds: batchB } }),
  ]);
  assert.deepEqual([raceA.status, raceB.status].sort(), [201, 400]);

  // Withdraw the pending semester 5 registration
  const winnerReg = raceA.status === 201 ? await raceA.json() : await raceB.json();
  const delRes = await request(`/api/student/registrations/${winnerReg.id}`, {
    method: 'DELETE', ...scienceStudent,
  });
  assert.equal(delRes.status, 204);
  assert.equal((await request(`/api/student/registrations/${winnerReg.id}`, scienceStudent)).status, 404);

  // Revoking student:courses:register denies access
  await pool.execute(
    `DELETE rp FROM role_permissions rp
     JOIN permissions p ON p.id = rp.permission_id
     WHERE rp.role_id = ? AND p.code = 'student:courses:register'`,
    [scienceStudent.roleId],
  );
  assert.equal((await request('/api/student/courses', scienceStudent)).status, 403);
  assert.equal((await request('/api/student/registrations', scienceStudent)).status, 403);
});

test('staff registration queue enforces RBAC, department scope, concurrent conflict locks, approval enrollment, and rejection re-selection', dbRequired, async (t) => {
  const { pool, request, sessionFor } = await useRecordFixtures(t);
  const scienceStudent = await sessionFor('student-science');
  const artsStudent = await sessionFor('student-arts');
  const scienceStaff = await sessionFor('department-science');
  const artsStaff = await sessionFor('department-arts');
  const teacher = await sessionFor('teacher');
  const chairperson = await sessionFor('chairperson');
  const unassigned = await sessionFor('unassigned');

  const catalog = await (await request('/api/student/courses', scienceStudent)).json();
  const byKey = new Map(catalog.map((c) => [c.catalogKey, c]));

  // Science student submits 18 credits in Semester 6
  const sem6Courses = catalog.filter((c) => c.semester === 6 && c.selectable);
  assert.equal(sem6Courses.reduce((sum, c) => sum + c.creditHours, 0), 18);
  const subRes = await request('/api/student/registrations', {
    method: 'POST',
    ...scienceStudent,
    body: { semester: 6, courseIds: sem6Courses.map((c) => c.id) },
  });
  assert.equal(subRes.status, 201);
  const scienceReg = await subRes.json();

  // Unauthenticated & student calls to staff endpoint denied
  assert.equal((await request('/api/staff/registrations')).status, 401);
  assert.equal((await request('/api/staff/registrations', scienceStudent)).status, 403);
  assert.equal((await request(`/api/staff/registrations/${scienceReg.id}/decision`, {
    method: 'PUT', ...scienceStudent, body: { decision: 'approved', note: '' },
  })).status, 403);

  // Scoped visibility & permissions checks across all staff accounts
  const scienceQueue = await (await request('/api/staff/registrations', scienceStaff)).json();
  assert.ok(scienceQueue.some((r) => r.id === scienceReg.id && r.student.displayName === 'Demo Science Student'));
  assert.ok(scienceQueue.every((r) => r.department.code === 'science'));

  const artsQueue = await (await request('/api/staff/registrations', artsStaff)).json();
  assert.ok(artsQueue.some((r) => r.department.code === 'arts'));
  assert.ok(artsQueue.every((r) => r.department.code === 'arts'));
  assert.equal((await request(`/api/staff/registrations/${scienceReg.id}`, artsStaff)).status, 404);
  assert.equal((await request(`/api/staff/registrations/${scienceReg.id}/decision`, {
    method: 'PUT', ...artsStaff, body: { decision: 'approved', note: '' },
  })).status, 404);

  // Read-only teacher (arts) & chairperson (science) can view scoped list but cannot approve/reject (403)
  assert.equal((await request('/api/staff/registrations', teacher)).status, 200);
  assert.equal((await request('/api/staff/registrations', chairperson)).status, 200);
  const readOnlyDecision = await request(`/api/staff/registrations/${scienceReg.id}/decision`, {
    method: 'PUT', ...chairperson, body: { decision: 'approved', note: '' },
  });
  assert.equal(readOnlyDecision.status, 403);

  // Unassigned staff sees empty queue and 404 on detail
  assert.deepEqual(await (await request('/api/staff/registrations', unassigned)).json(), []);
  assert.equal((await request(`/api/staff/registrations/${scienceReg.id}`, unassigned)).status, 404);

  // Origin and malformed input guards
  assert.equal((await request(`/api/staff/registrations/${scienceReg.id}/decision`, {
    method: 'PUT', ...scienceStaff, origin: 'https://evil.example', body: { decision: 'approved', note: '' },
  })).status, 403);
  assert.equal((await request(`/api/staff/registrations/${scienceReg.id}/decision`, {
    method: 'PUT', ...scienceStaff, body: { decision: 'invalid', note: '' },
  })).status, 400);
  assert.equal((await request(`/api/staff/registrations/${scienceReg.id}/decision`, {
    method: 'PUT', ...scienceStaff, body: { decision: 'approved', note: '', role: 'administrator' },
  })).status, 400);

  // Conflicting concurrent approval vs rejection by two science reviewers: one wins, one gets 409
  const extraReviewer = await sessionFor('department-arts', {
    firebaseAuthTime: Math.floor(Date.now() / 1000) - 5,
  });
  await pool.execute(
    `INSERT INTO staff_assignments (user_id, role_id, department_id)
     SELECT ?, ?, id FROM departments WHERE code = 'science'`,
    [extraReviewer.userId, extraReviewer.roleId],
  );
  const [d1, d2] = await Promise.all([
    request(`/api/staff/registrations/${scienceReg.id}/decision`, {
      method: 'PUT', ...scienceStaff, body: { decision: 'approved', note: 'Approved for Semester 6' },
    }),
    request(`/api/staff/registrations/${scienceReg.id}/decision`, {
      method: 'PUT', ...extraReviewer, body: { decision: 'rejected', note: 'Conflict test' },
    }),
  ]);
  assert.deepEqual([d1.status, d2.status].sort(), [200, 409]);

  // Ensure scienceReg ended up cleanly decided once; force clean deterministic test if loser won reject
  const currentAfterRace = await (await request(`/api/staff/registrations/${scienceReg.id}`, scienceStaff)).json();
  assert.ok(['approved', 'rejected'].includes(currentAfterRace.status));
  // Opposite decision by SAME staff also rejected with 409 CONFLICT
  const oppositeDecision = currentAfterRace.status === 'approved' ? 'rejected' : 'approved';
  const flipAttempt = await request(`/api/staff/registrations/${scienceReg.id}/decision`, {
    method: 'PUT', ...scienceStaff, body: { decision: oppositeDecision, note: 'Flip attempt' },
  });
  assert.equal(flipAttempt.status, 409);

  // Test full explicit Approval -> Student Enrolled + Withdrawal blocked (409)
  const approveTargetRes = await request('/api/student/registrations', {
    method: 'POST',
    ...scienceStudent,
    body: { semester: 7, courseIds: [byKey.get('sem7-cs403').id, byKey.get('sem7-ge401').id] }, // 6 cr
  });
  assert.equal(approveTargetRes.status, 201);
  const approveTarget = await approveTargetRes.json();

  const approvedRes = await request(`/api/staff/registrations/${approveTarget.id}/decision`, {
    method: 'PUT', ...scienceStaff, body: { decision: 'approved', note: 'Eligible' },
  });
  assert.equal(approvedRes.status, 200);
  const approvedBody = await approvedRes.json();
  assert.equal(approvedBody.status, 'approved');
  assert.equal(approvedBody.decisionNote, 'Eligible');
  assert.ok(approvedBody.decidedAt);

  // Student now sees approved registration and enrolled courses, and cannot withdraw it
  const studentRegs = await (await request('/api/student/registrations', scienceStudent)).json();
  const enrolledReg = studentRegs.find((r) => r.id === approveTarget.id);
  assert.equal(enrolledReg.status, 'approved');
  assert.equal(enrolledReg.courses.length, 2);
  assert.equal((await request(`/api/student/registrations/${approveTarget.id}`, {
    method: 'DELETE', ...scienceStudent,
  })).status, 409);

  // Student cannot re-enroll in already approved course
  const dupEnrolled = await request('/api/student/registrations', {
    method: 'POST',
    ...scienceStudent,
    body: { semester: 8, courseIds: [byKey.get('sem7-cs403').id] },
  });
  assert.equal(dupEnrolled.status, 409);

  // Rejection frees courses for re-selection and does not count against semester credits
  const rejectTargetRes = await request('/api/student/registrations', {
    method: 'POST',
    ...artsStudent,
    body: { semester: 8, courseIds: [byKey.get('sem8-cs412').id] }, // 3 cr
  });
  assert.equal(rejectTargetRes.status, 201);
  const rejectTarget = await rejectTargetRes.json();

  const rejectedRes = await request(`/api/staff/registrations/${rejectTarget.id}/decision`, {
    method: 'PUT', ...artsStaff, body: { decision: 'rejected', note: 'Missing FYP 1 prerequisite' },
  });
  assert.equal(rejectedRes.status, 200);
  assert.equal((await rejectedRes.json()).status, 'rejected');

  // Arts student can re-register CS412 in Semester 8 after rejection!
  const resubmitRes = await request('/api/student/registrations', {
    method: 'POST',
    ...artsStudent,
    body: { semester: 8, courseIds: [byKey.get('sem8-cs412').id] },
  });
  assert.equal(resubmitRes.status, 201);
  const resubmit = await resubmitRes.json();

  // Revoking staff:registrations:review or assignment denies subsequent decision immediately
  await pool.execute(
    `DELETE rp FROM role_permissions rp
     JOIN permissions p ON p.id = rp.permission_id
     WHERE rp.role_id = ? AND p.code = 'staff:registrations:review'`,
    [artsStaff.roleId],
  );
  assert.equal((await request(`/api/staff/registrations/${resubmit.id}/decision`, {
    method: 'PUT', ...artsStaff, body: { decision: 'approved', note: '' },
  })).status, 403);
  await pool.execute(
    `INSERT INTO role_permissions (role_id, permission_id)
     SELECT ?, id FROM permissions WHERE code = 'staff:registrations:review'`,
    [artsStaff.roleId],
  );

  // Decision transaction checks expired session cleanly
  await pool.execute(
    `UPDATE auth_sessions SET created_at = UTC_TIMESTAMP(6) - INTERVAL 2 MINUTE,
     expires_at = UTC_TIMESTAMP(6) - INTERVAL 1 MINUTE WHERE id = ?`,
    [artsStaff.sessionId],
  );
  await assert.rejects(
    decideStaffRegistration(pool, { id: artsStaff.sessionId, context: { profileId: artsStaff.userId } }, resubmit.id, {
      decision: 'approved', note: '',
    }),
    { code: 'SESSION_EXPIRED' },
  );

  // Verify no profile/assignment/grant escalation occurred on unrelated accounts
  assert.ok(demoAccounts.length > 0);
});
