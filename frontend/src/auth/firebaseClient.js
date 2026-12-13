import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, initializeAuth, inMemoryPersistence, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { exchangeSession } from '../api/auth.js';

let auth;

function getFirebaseAuth() {
  if (auth) return auth;
  const config = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
  };
  if (Object.values(config).some((value) => !value)) {
    throw new Error('Firebase web configuration is missing.');
  }
  const emulator = import.meta.env.VITE_FIREBASE_AUTH_EMULATOR_URL;
  if (emulator) {
    const url = URL.parse(emulator);
    if (!import.meta.env.DEV || !config.projectId.startsWith('demo-') || url?.origin !== emulator
      || url?.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
      throw new Error('Firebase emulator configuration must use a loopback demo project.');
    }
  }
  const instance = initializeAuth(initializeApp(config), { persistence: inMemoryPersistence });
  if (emulator) connectAuthEmulator(instance, emulator);
  auth = instance;
  return auth;
}

export async function openSession(email, password) {
  const firebase = getFirebaseAuth();
  try {
    const result = await signInWithEmailAndPassword(firebase, email, password);
    return await exchangeSession(await result.user.getIdToken());
  } finally {
    await signOut(firebase);
  }
}
