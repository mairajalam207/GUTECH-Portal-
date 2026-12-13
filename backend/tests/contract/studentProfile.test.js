import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../../src/app.js';
import { detectImageMime, MAX_PROFILE_PHOTO_BYTES } from '../../src/routes/studentProfile.js';
import { seedDemoData } from '../../scripts/seedDemo.js';
import { insertPortalSession, useTestDatabase } from '../helpers/fixtures.js';

function makePng(totalLength = 32) {
  const buf = Buffer.alloc(totalLength, 0x2a);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf);
  return buf;
}

function makeJpeg(totalLength = 32) {
  const buf = Buffer.alloc(totalLength, 0x11);
  Buffer.from([0xff, 0xd8, 0xff, 0xe0]).copy(buf);
  return buf;
}

function makeWebp(totalLength = 32) {
  const buf = Buffer.alloc(totalLength, 0x33);
  Buffer.from('RIFF', 'ascii').copy(buf, 0);
  buf.writeUInt32LE(totalLength - 8, 4);
  Buffer.from('WEBP', 'ascii').copy(buf, 8);
  return buf;
}

test('detectImageMime validates PNG, JPEG, and WebP signatures strictly', () => {
  assert.equal(detectImageMime(makePng()), 'image/png');
  assert.equal(detectImageMime(makeJpeg()), 'image/jpeg');
  assert.equal(detectImageMime(makeWebp()), 'image/webp');
  assert.equal(detectImageMime(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')), null);
  assert.equal(detectImageMime(Buffer.from('GIF89a......')), null);
  assert.equal(detectImageMime(Buffer.from([0x89, 0x50, 0x4e])), null);
});

test('student profile photo endpoints enforce ownership, role access, image validation, and expiry', {
  skip: !process.env.TEST_DB_USER,
}, async (t) => {
  const pool = await useTestDatabase(t);
  await seedDemoData(pool);
  const appOrigin = 'https://portal.example.test';
  const server = createApp({
    appOrigin, secureCookies: false, sessionTtlMinutes: 120, firebase: { projectId: 'demo-gu-tech-portal' },
  }, { pool, auth: { getUser: async (uid) => ({ uid }) } }).listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;

  async function sessionFor(suffix, options) {
    const [[profile]] = await pool.execute(
      'SELECT id AS userId, role_id AS roleId FROM user_profiles WHERE firebase_uid = ?', [`demo-${suffix}`],
    );
    const { id, secret } = await insertPortalSession(pool, { userId: profile.userId, ...options });
    return { ...profile, sessionId: id, cookie: `gu_tech_session=${secret}` };
  }

  function call(path, { method = 'GET', cookie, origin = appOrigin, contentType, body } = {}) {
    return fetch(`${base}${path}`, {
      method,
      headers: {
        ...(cookie && { Cookie: cookie }),
        ...(origin && { Origin: origin }),
        ...(contentType && { 'Content-Type': contentType }),
      },
      body,
    });
  }

  // Unauthenticated and Origin guards
  assert.equal((await call('/api/student/profile')).status, 401);
  assert.equal((await call('/api/student/profile/photo')).status, 401);
  assert.equal((await call('/api/student/profile/photo', { method: 'PUT', contentType: 'image/png', body: makePng() })).status, 401);
  assert.equal((await call('/api/student/profile/photo', { method: 'DELETE' })).status, 401);
  assert.equal((await call('/api/student/profile/photo', { method: 'PUT', origin: null })).status, 403);
  assert.equal((await call('/api/student/profile/photo', { method: 'DELETE', origin: 'https://evil.example' })).status, 403);

  // Staff roles cannot read or modify student profiles/photos
  const artsStudent = await sessionFor('student-arts');
  const scienceStudent = await sessionFor('student-science');
  for (const staffRole of ['teacher', 'department-arts']) {
    const staff = await sessionFor(staffRole);
    assert.equal((await call('/api/student/profile', { cookie: staff.cookie })).status, 403);
    assert.equal((await call('/api/student/profile/photo', { cookie: staff.cookie })).status, 403);
    assert.equal((await call('/api/student/profile/photo', {
      method: 'PUT', cookie: staff.cookie, contentType: 'image/png', body: makePng(),
    })).status, 403);
    assert.equal((await call('/api/student/profile/photo', { method: 'DELETE', cookie: staff.cookie })).status, 403);
  }

  // Initial student profile state has no photo
  const initialRes = await call('/api/student/profile', { cookie: artsStudent.cookie });
  assert.equal(initialRes.status, 200);
  const initialProfile = await initialRes.json();
  assert.equal(initialProfile.profileId, artsStudent.userId);
  assert.equal(initialProfile.hasPhoto, false);
  assert.equal(initialProfile.photoUrl, null);
  assert.equal((await call('/api/student/profile/photo', { cookie: artsStudent.cookie })).status, 404);
  assert.equal((await call(`/api/student/profile/photo/${scienceStudent.userId}`, { cookie: artsStudent.cookie })).status, 404);

  // Image type and size validation
  const svgRes = await call('/api/student/profile/photo', {
    method: 'PUT', cookie: artsStudent.cookie, contentType: 'image/svg+xml', body: Buffer.from('<svg></svg>'),
  });
  assert.equal(svgRes.status, 415);
  assert.equal((await svgRes.json()).error.code, 'UNSUPPORTED_IMAGE_TYPE');

  const spoofedRes = await call('/api/student/profile/photo', {
    method: 'PUT', cookie: artsStudent.cookie, contentType: 'image/png', body: Buffer.from('<svg>not png</svg>'),
  });
  assert.equal(spoofedRes.status, 415);
  assert.equal((await spoofedRes.json()).error.code, 'UNSUPPORTED_IMAGE_TYPE');

  const mismatchedMagic = await call('/api/student/profile/photo', {
    method: 'PUT', cookie: artsStudent.cookie, contentType: 'image/png', body: makeJpeg(),
  });
  assert.equal(mismatchedMagic.status, 415);

  const emptyRes = await call('/api/student/profile/photo', {
    method: 'PUT', cookie: artsStudent.cookie, contentType: 'image/png', body: Buffer.alloc(0),
  });
  assert.equal(emptyRes.status, 400);

  const tooBigRes = await call('/api/student/profile/photo', {
    method: 'PUT', cookie: artsStudent.cookie, contentType: 'image/png', body: makePng(MAX_PROFILE_PHOTO_BYTES + 1),
  });
  assert.equal(tooBigRes.status, 413);
  assert.equal((await tooBigRes.json()).error.code, 'PHOTO_TOO_LARGE');

  // Upload PNG (including max exact size test), download, verify isolation from other student
  const maxPng = makePng(MAX_PROFILE_PHOTO_BYTES);
  const uploadRes = await call('/api/student/profile/photo', {
    method: 'PUT', cookie: artsStudent.cookie, contentType: 'image/png', body: maxPng,
  });
  assert.equal(uploadRes.status, 200);
  const uploadedProfile = await uploadRes.json();
  assert.equal(uploadedProfile.hasPhoto, true);
  assert.equal(uploadedProfile.mimeType, 'image/png');
  assert.equal(uploadedProfile.byteSize, maxPng.length);
  assert.match(uploadedProfile.photoUrl, /^\/api\/student\/profile\/photo\?v=\d+$/);

  const downloadRes = await call(uploadedProfile.photoUrl, { cookie: artsStudent.cookie });
  assert.equal(downloadRes.status, 200);
  assert.equal(downloadRes.headers.get('cache-control'), 'no-store');
  assert.equal(downloadRes.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(downloadRes.headers.get('content-security-policy'), "default-src 'none'");
  assert.equal(downloadRes.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await downloadRes.arrayBuffer()), maxPng);

  // Other student remains completely isolated
  const otherProfileRes = await call('/api/student/profile', { cookie: scienceStudent.cookie });
  assert.equal((await otherProfileRes.json()).hasPhoto, false);
  assert.equal((await call('/api/student/profile/photo', { cookie: scienceStudent.cookie })).status, 404);
  assert.equal((await call(uploadedProfile.photoUrl, { cookie: scienceStudent.cookie })).status, 404);
  assert.equal((await call('/api/student/profile/photo', { method: 'DELETE', cookie: scienceStudent.cookie })).status, 200);
  assert.equal((await call('/api/student/profile/photo', { cookie: artsStudent.cookie })).status, 200);

  // Replace with JPEG and WebP cleanly
  const jpeg = makeJpeg(64);
  const replaceRes = await call('/api/student/profile/photo', {
    method: 'PUT', cookie: artsStudent.cookie, contentType: 'image/jpeg', body: jpeg,
  });
  assert.equal(replaceRes.status, 200);
  const replacedProfile = await replaceRes.json();
  assert.equal(replacedProfile.mimeType, 'image/jpeg');
  assert.notEqual(replacedProfile.photoUrl, uploadedProfile.photoUrl);

  const webp = makeWebp(48);
  const webpRes = await call('/api/student/profile/photo', {
    method: 'PUT', cookie: artsStudent.cookie, contentType: 'image/webp', body: webp,
  });
  assert.equal(webpRes.status, 200);
  assert.equal((await webpRes.json()).mimeType, 'image/webp');

  // Expired session cannot replace or delete persisted photo
  const expiredArts = await sessionFor('student-arts', {
    firebaseAuthTime: Math.floor(Date.now() / 1000) - 10,
    now: new Date(Date.now() - 120_000),
    expiresAt: new Date(Date.now() - 60_000),
  });
  assert.equal((await call('/api/student/profile/photo', {
    method: 'PUT', cookie: expiredArts.cookie, contentType: 'image/png', body: makePng(24),
  })).status, 401);
  assert.equal((await call('/api/student/profile/photo', { method: 'DELETE', cookie: expiredArts.cookie })).status, 401);

  // Delete rejects non-empty body and cleanly removes existing photo when empty
  assert.equal((await call('/api/student/profile/photo', {
    method: 'DELETE', cookie: artsStudent.cookie, contentType: 'application/json', body: '{}',
  })).status, 400);

  const deleteRes = await call('/api/student/profile/photo', { method: 'DELETE', cookie: artsStudent.cookie });
  assert.equal(deleteRes.status, 200);
  const deletedProfile = await deleteRes.json();
  assert.equal(deletedProfile.hasPhoto, false);
  assert.equal(deletedProfile.photoUrl, null);
  assert.equal((await call('/api/student/profile/photo', { cookie: artsStudent.cookie })).status, 404);
  assert.equal((await call('/api/student/profile/photo', { method: 'DELETE', cookie: artsStudent.cookie })).status, 200);

  // Revoking student permission denies profile/photo access cleanly
  await pool.execute('DELETE FROM role_permissions WHERE role_id = ?', [artsStudent.roleId]);
  assert.equal((await call('/api/student/profile', { cookie: artsStudent.cookie })).status, 403);
  assert.equal((await call('/api/student/profile/photo', {
    method: 'PUT', cookie: artsStudent.cookie, contentType: 'image/png', body: makePng(24),
  })).status, 403);
});
