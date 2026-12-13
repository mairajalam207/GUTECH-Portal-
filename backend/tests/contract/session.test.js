import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../../src/app.js';
import { createFirebaseAdmin } from '../../src/auth/firebaseAdmin.js';
import { readFirebaseConfig } from '../../src/config.js';
import { pruneSessions } from '../../src/db/sessions.js';
import { seedDemoData } from '../../scripts/seedDemo.js';
import { insertPortalSession, useTestDatabase } from '../helpers/fixtures.js';

const emulatorHost = process.env.TEST_FIREBASE_AUTH_EMULATOR_HOST;
const projectId = 'demo-gu-tech-portal';
const appOrigin = 'https://portal.example.test';

test('session routes verify Firebase identity and enforce the session lifecycle', {
  skip: !(emulatorHost && process.env.TEST_DB_USER),
}, async (t) => {
  const pool = await useTestDatabase(t);
  await seedDemoData(pool);
  const previousHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  process.env.FIREBASE_AUTH_EMULATOR_HOST = emulatorHost;
  const firebase = createFirebaseAdmin(readFirebaseConfig({
    FIREBASE_PROJECT_ID: projectId,
    FIREBASE_AUTH_EMULATOR_HOST: emulatorHost,
  }, 'test'));
  const { auth } = firebase;
  const uids = [];
  t.after(async () => {
    try {
      await Promise.all(uids.map((uid) => auth.deleteUser(uid)));
    } finally {
      await firebase.close();
      if (previousHost === undefined) delete process.env.FIREBASE_AUTH_EMULATOR_HOST;
      else process.env.FIREBASE_AUTH_EMULATOR_HOST = previousHost;
    }
  });
  async function newAccount(role, status = 'active') {
    const uid = `test-${randomBytes(12).toString('hex')}`;
    const email = `${uid}@portal.example.test`;
    const password = randomBytes(16).toString('hex');
    await auth.createUser({ uid, email, password });
    uids.push(uid);
    const [profile] = await pool.execute(
      `INSERT INTO user_profiles (firebase_uid, role_id, status, display_name)
       SELECT ?, id, ?, 'Fictional Contract User' FROM roles WHERE code = ?`, [uid, status, role],
    );
    const response = await fetch(
      `http://${emulatorHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-api-key`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
      },
    );
    assert.equal(response.status, 200);
    return { uid, userId: profile.insertId, idToken: (await response.json()).idToken };
  }

  const server = createApp({
    appOrigin, secureCookies: true, sessionTtlMinutes: 120, firebase: { projectId },
  }, { pool, auth }).listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  function request(path, { method = 'GET', body, cookie, origin = appOrigin } = {}) {
    return fetch(`${base}${path}`, {
      method,
      headers: {
        ...(origin && { Origin: origin }),
        ...(body && { 'Content-Type': 'application/json' }),
        ...(cookie && { Cookie: cookie }),
      },
      body: body && JSON.stringify(body),
    });
  }
  const exchange = (idToken, extras) => request('/api/auth/session', {
    method: 'POST', body: { idToken }, ...extras,
  });
  const end = (cookie) => request('/api/auth/session', { method: 'DELETE', cookie });
  const me = (cookie) => request('/api/me', { cookie });

  assert.equal((await me()).status, 401);
  assert.equal((await exchange('invalid-token')).status, 401);
  assert.equal((await exchange('invalid-token', { origin: null })).status, 403);
  assert.equal((await exchange('invalid-token', { body: { idToken: 'token', role: 'admin' } })).status, 400);

  const student = await newAccount('student');
  const [first, duplicate] = (await Promise.all([
    exchange(student.idToken),
    exchange(student.idToken),
  ])).sort((left, right) => left.status - right.status);
  assert.equal(first.status, 201);
  assert.equal(duplicate.status, 409);
  assert.equal(first.headers.get('cache-control'), 'no-store');
  const issued = first.headers.get('set-cookie');
  assert.match(issued, /^__Host-gu_tech_session=/);
  assert.match(issued, /; HttpOnly\b/i);
  assert.match(issued, /; Secure\b/i);
  assert.match(issued, /; SameSite=Lax\b/i);
  assert.doesNotMatch(issued, /; (Domain|Expires|Max-Age)=/i);
  const cookie = issued.split(';')[0];
  const expected = {
    profileId: student.userId,
    displayName: 'Fictional Contract User',
    audience: 'student',
    role: 'student',
    capabilities: ['student:courses:register', 'student:records:read'],
  };
  assert.deepEqual(await first.json(), expected);
  assert.deepEqual(await (await me(cookie)).json(), expected);
  const [[stored]] = await pool.execute(
    'SELECT secret_hash, expires_at, created_at FROM auth_sessions WHERE user_id = ?', [student.userId],
  );
  assert.equal(stored.secret_hash.length, 32);
  assert.notEqual(stored.secret_hash.toString('base64url'), cookie.split('=')[1]);

  const staff = await newAccount('department_staff');
  const rotated = await exchange(staff.idToken, { cookie });
  assert.equal(rotated.status, 201);
  const staffCookie = rotated.headers.get('set-cookie').split(';')[0];
  const staffContext = await rotated.json();
  assert.equal(staffContext.audience, 'staff');
  assert.equal(staffContext.role, 'department_staff');
  assert.deepEqual(staffContext.capabilities, [
    'staff:records:read',
    'staff:records:review',
    'staff:registrations:read',
    'staff:registrations:review',
  ]);
  assert.equal((await me(cookie)).status, 401);
  assert.equal((await exchange(student.idToken)).status, 409);

  const removed = await end(staffCookie);
  assert.equal(removed.status, 204);
  assert.match(removed.headers.get('set-cookie'), /; Expires=/i);
  assert.equal((await end(staffCookie)).status, 204);
  assert.equal((await end()).status, 204);
  assert.equal((await me(staffCookie)).status, 401);

  const disabled = await newAccount('student', 'disabled');
  const unlinked = await newAccount('missing');
  for (const { idToken } of [disabled, unlinked]) assert.equal((await exchange(idToken)).status, 403);
  const expired = await insertPortalSession(pool, {
    userId: student.userId, now: new Date(Date.now() - 360_000),
    expiresAt: new Date(Date.now() - 300_000),
  });
  const sessionCookie = (secret) => `${cookie.split('=')[0]}=${secret}`;
  assert.equal((await me(sessionCookie(expired.secret))).status, 401);
  const recentExpiry = await insertPortalSession(pool, {
    userId: student.userId, now: new Date(Date.now() - 60_000),
    expiresAt: new Date(Date.now() - 1000),
  });
  assert.equal(await pruneSessions(pool), 1);
  const [[recent]] = await pool.execute('SELECT id FROM auth_sessions WHERE id = ?', [recentExpiry.id]);
  assert.equal(recent.id, recentExpiry.id);

  const current = await newAccount('student');
  const live = await insertPortalSession(pool, { userId: current.userId });
  assert.equal((await me(sessionCookie(live.secret))).status, 200);
  await auth.updateUser(current.uid, { disabled: true });
  const disabledSession = await me(sessionCookie(live.secret));
  assert.equal(disabledSession.status, 403);
  assert.equal((await disabledSession.json()).error.code, 'ACCOUNT_UNAVAILABLE');
  const disabledExchange = await exchange(current.idToken);
  assert.equal(disabledExchange.status, 403);
  assert.equal((await disabledExchange.json()).error.code, 'ACCOUNT_UNAVAILABLE');
  const [[revoked]] = await pool.execute('SELECT revoked_at FROM auth_sessions WHERE id = ?', [live.id]);
  assert.ok(revoked.revoked_at);
});
