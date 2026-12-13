import { randomUUID } from 'node:crypto';
import { applicationDefault, deleteApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

export function createFirebaseAdmin({ projectId, emulatorHost }) {
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST !== emulatorHost) {
    throw new Error('Firebase Admin emulator environment differs from the validated configuration.');
  }

  const app = initializeApp({
    projectId,
    // The Auth Emulator uses a local owner token. Supply ADC only for hosted Firebase.
    ...(emulatorHost ? {} : { credential: applicationDefault() }),
  }, `portal-${randomUUID()}`);
  return { auth: getAuth(app), close: () => deleteApp(app) };
}
