import assert from 'node:assert/strict';
import { test } from 'node:test';
import { useRecordFixtures } from '../helpers/recordFixtures.js';

test('access errors fail closed and only disclose unavailable accounts after verification', {
  skip: !process.env.TEST_DB_USER,
}, async (t) => {
  const projectId = 'demo-gu-tech-portal';
  let providerError;
  let account = {};
  let verifiedUid = 'demo-disabled';
  const auth = {
    async verifyIdToken() {
      if (providerError) throw providerError;
      return { uid: verifiedUid, aud: projectId, iss: `https://securetoken.google.com/${projectId}`,
        auth_time: Math.floor(Date.now() / 1000) };
    },
    async getUser(uid) {
      if (providerError) throw providerError;
      return { uid, ...account };
    },
  };
  const { pool, sessionFor, request, records } = await useRecordFixtures(t, auth);

  async function assertError(response, status, code) {
    assert.equal(response.status, status);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.has('set-cookie'), false);
    const body = await response.json();
    assert.deepEqual(Object.keys(body), ['error']);
    assert.equal(body.error.code, code);
    assert.doesNotMatch(body.error.message, /sentinel|demo-/i);
    return body;
  }
  const me = (cookie) => request('/api/me', { cookie });
  const exchange = () => request('/api/auth/session', { method: 'POST', body: { idToken: 'sentinel-token' } });
  function providerFailure(code) {
    providerError = Object.assign(new Error('sentinel provider detail'), { code });
  }

  const absent = await assertError(await me(), 401, 'SIGN_IN_REQUIRED');
  const revoked = await sessionFor('student-arts');
  await pool.execute('UPDATE auth_sessions SET revoked_at = UTC_TIMESTAMP(6) WHERE id = ?', [revoked.sessionId]);
  assert.deepEqual(await assertError(await me(revoked.cookie), 401, 'SIGN_IN_REQUIRED'), absent);

  const expired = await sessionFor('department-arts');
  await pool.execute(`UPDATE auth_sessions
    SET created_at = UTC_TIMESTAMP(6) - INTERVAL 2 MINUTE, expires_at = UTC_TIMESTAMP(6) - INTERVAL 1 MINUTE
    WHERE id = ?`, [expired.sessionId]);
  await assertError(await me(expired.cookie), 401, 'SESSION_EXPIRED');
  const arts = records.find(({ department }) => department === 'arts');
  await assertError(await request(`/api/staff/records/${arts.id}/review`,
    { method: 'PUT', cookie: expired.cookie }), 401, 'SESSION_EXPIRED');
  const [[unchanged]] = await pool.execute('SELECT review_status FROM student_records WHERE id = ?', [arts.id]);
  assert.equal(unchanged.review_status, 'pending');

  providerFailure('auth/invalid-id-token');
  await assertError(await exchange(), 401, 'INVALID_IDENTITY');
  providerFailure('auth/user-disabled');
  await assertError(await exchange(), 403, 'ACCOUNT_UNAVAILABLE');
  providerError = undefined;
  await assertError(await exchange(), 403, 'ACCOUNT_UNAVAILABLE');
  verifiedUid = 'demo-unlinked';
  await assertError(await exchange(), 403, 'ACCOUNT_UNAVAILABLE');
  await pool.execute("INSERT INTO roles (code, audience) VALUES ('unknown_role', 'staff')");
  await pool.execute(`INSERT INTO user_profiles (firebase_uid, display_name, role_id)
    SELECT ?, 'Fictional Test User', id FROM roles WHERE code = 'unknown_role'`, [verifiedUid]);
  await assertError(await exchange(), 403, 'ACCOUNT_UNAVAILABLE');
  const unknownRole = await sessionFor('unlinked');
  await assertError(await me(unknownRole.cookie), 403, 'ACCOUNT_UNAVAILABLE');

  const states = ['application-disabled', 'provider-disabled', 'provider-deleted', 'provider-revoked'];
  for (const [index, state] of states.entries()) {
    const previous = await sessionFor('student-science', {
      firebaseAuthTime: Math.floor(Date.now() / 1000) - 10 * (index + 1),
    });
    if (state === 'application-disabled') {
      await pool.execute("UPDATE user_profiles SET status = 'disabled' WHERE id = ?", [previous.userId]);
    }
    if (state === 'provider-disabled') account = { disabled: true };
    if (state === 'provider-deleted') providerFailure('auth/user-not-found');
    if (state === 'provider-revoked') account = { tokensValidAfterTime: new Date(Date.now() + 60_000).toISOString() };
    const needsSignIn = state === 'provider-revoked';
    await assertError(await me(previous.cookie), needsSignIn ? 401 : 403,
      needsSignIn ? 'SIGN_IN_REQUIRED' : 'ACCOUNT_UNAVAILABLE');
    account = {};
    providerError = undefined;
    await pool.execute("UPDATE user_profiles SET status = 'active' WHERE id = ?", [previous.userId]);
    assert.deepEqual(await assertError(await me(previous.cookie), 401, 'SIGN_IN_REQUIRED'), absent);
  }

  const live = await sessionFor('student-arts', { firebaseAuthTime: Math.floor(Date.now() / 1000) - 30 });
  providerFailure('auth/internal-error');
  await assertError(await exchange(), 503, 'SERVICE_UNAVAILABLE');
  await assertError(await me(live.cookie), 503, 'SERVICE_UNAVAILABLE');
  providerError = undefined;
  assert.equal((await me(live.cookie)).status, 200);
  const { request: unavailable } = await useRecordFixtures(t, auth, {
    runtimePool: {
      async execute() { throw new Error('sentinel database detail'); },
      async getConnection() { throw new Error('sentinel database detail'); },
    },
  });
  await assertError(await unavailable('/api/me', { cookie: live.cookie }), 503, 'SERVICE_UNAVAILABLE');
  await assertError(await unavailable('/api/auth/session', { method: 'DELETE', cookie: live.cookie }),
    503, 'SERVICE_UNAVAILABLE');
  await assertError(await unavailable('/api/auth/session', { method: 'POST', body: { idToken: 'sentinel-token' } }),
    503, 'SERVICE_UNAVAILABLE');
});
