import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../src/app.js';
import { readConfig } from '../src/config.js';
import { requireEmptyBody, requireJson, validateJson } from '../src/middleware/requestValidation.js';

const localEnv = {
  APP_ORIGIN: 'http://localhost:5173',
  FIREBASE_PROJECT_ID: 'demo-gu-tech-portal',
  FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
  DB_NAME: 'gu_tech_test',
  DB_USER: 'fixture-user',
  DB_PASSWORD: 'fixture-placeholder',
};

test('local and hosted configuration reject unsafe or invalid values', () => {
  assert.equal(readConfig(localEnv).sessionTtlMinutes, 120);
  assert.throws(() => readConfig({ ...localEnv, NODE_ENV: 'production' }), /disabled in production/);
  assert.throws(() => readConfig({ ...localEnv, FIREBASE_AUTH_EMULATOR_HOST: 'example.test:9099' }), /loopback/);
  assert.throws(() => readConfig({ ...localEnv, FIREBASE_PROJECT_ID: 'hosted-project' }), /demo-/);
  assert.throws(() => readConfig({ ...localEnv, APP_ORIGIN: 'http://localhost:5173/' }), /exact/);
  assert.throws(() => readConfig({ ...localEnv, PORT: '0' }), /PORT/);
  const hosted = readConfig({
    ...localEnv,
    NODE_ENV: 'production',
    APP_ORIGIN: 'https://portal.example.test',
    FIREBASE_PROJECT_ID: 'hosted-project',
    FIREBASE_AUTH_EMULATOR_HOST: undefined,
  });
  assert.equal(hosted.secureCookies, true);
});

test('API scaffold checks mutation Origin and keeps errors uncached and generic', async (t) => {
  const app = createApp(readConfig(localEnv));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;

  const health = await fetch(`${origin}/api/health`);
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: 'ok' });
  assert.equal(health.headers.get('x-powered-by'), null);
  assert.equal(health.headers.get('cache-control'), 'no-store');

  const missingOrigin = await fetch(`${origin}/api/foundation-check`, { method: 'POST' });
  assert.equal(missingOrigin.status, 403);
  assert.equal((await missingOrigin.json()).error.code, 'INVALID_ORIGIN');

  const malformed = await fetch(`${origin}/api/foundation-check`, {
    method: 'POST',
    headers: { Origin: localEnv.APP_ORIGIN, 'Content-Type': 'application/json' },
    body: '{""}',
  });
  assert.equal(malformed.status, 400);
  assert.equal((await malformed.json()).error.code, 'INVALID_INPUT');
  assert.equal(malformed.headers.get('cache-control'), 'no-store');

  const valid = await fetch(`${origin}/api/foundation-check`, {
    method: 'POST',
    headers: { Origin: localEnv.APP_ORIGIN, 'Content-Type': 'application/json' },
    body: '{}',
  });
  assert.equal(valid.status, 404);
  await valid.json();
});

test('shared validators enforce expected JSON fields and empty writes', () => {
  const requireLabel = validateJson({ label: (value) => typeof value === 'string' && value.length > 0 });
  function validate(middleware, request) {
    let result;
    middleware(request, {}, (error) => { result = error?.code ?? 'allowed'; });
    return result;
  }
  assert.equal(validate(requireLabel, { body: { label: 'Demo' } }), 'allowed');
  assert.equal(validate(requireLabel, { body: { label: 'Demo', status: 'active' } }), 'INVALID_INPUT');
  assert.equal(validate(requireLabel, { body: { label: 1 } }), 'INVALID_INPUT');
  assert.equal(validate(requireJson, { is: () => false }), 'JSON_REQUIRED');
  assert.equal(validate(requireEmptyBody, { get: () => undefined }), 'allowed');
  assert.equal(validate(requireEmptyBody, { get: () => '2' }), 'INVALID_INPUT');
});
