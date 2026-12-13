import { once } from 'node:events';
import { createApp } from '../../src/app.js';
import { seedDemoData } from '../../scripts/seedDemo.js';
import { insertPortalSession, useTestDatabase } from './fixtures.js';

export async function useRecordFixtures(t, auth = { getUser: async (uid) => ({ uid }) }, options = {}) {
  const pool = await useTestDatabase(t);
  await seedDemoData(pool);
  const appOrigin = 'https://portal.example.test';
  const server = createApp({
    appOrigin, secureCookies: false, sessionTtlMinutes: 120, firebase: { projectId: 'demo-gu-tech-portal' },
  }, { pool: options.runtimePool ?? pool, auth }).listen(0, '127.0.0.1');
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

  function request(path, { cookie, method = 'GET', body, origin = appOrigin } = {}) {
    return fetch(`${base}${path}`, {
      method,
      headers: {
        ...(cookie && { Cookie: cookie }),
        ...(origin && { Origin: origin }),
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  const [records] = await pool.execute(`SELECT r.id, r.summary, r.review_status AS reviewStatus,
    d.code AS department FROM student_records r JOIN departments d ON d.id = r.department_id`);
  return { pool, sessionFor, request, records };
}
