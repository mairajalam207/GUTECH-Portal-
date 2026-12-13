function required(env, name) {
  const value = env[name];
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${name} is required.`);
  return value;
}

function integer(value, name, min, max) {
  if (!/^\d+$/.test(value) || Number(value) < min || Number(value) > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}.`);
  }
  return Number(value);
}

export function isLoopback(host) {
  return ['localhost', '127.0.0.1', '::1', '[::1]'].includes(host);
}

export function readDatabaseConfig(env = process.env) {
  const host = env.DB_HOST || '127.0.0.1';
  return {
    host,
    port: integer(env.DB_PORT || '3306', 'DB_PORT', 1, 65535),
    database: required(env, 'DB_NAME'),
    user: required(env, 'DB_USER'),
    password: required(env, 'DB_PASSWORD'),
    // MySQL 8.4's default authentication can retrieve the RSA key on local TCP only.
    allowPublicKeyRetrieval: isLoopback(host),
  };
}

export function readSetupDatabaseConfig(env = process.env) {
  const user = required(env, 'DB_SETUP_USER');
  const password = required(env, 'DB_SETUP_PASSWORD');
  if (user === env.DB_USER) throw new Error('Use a separate database setup user.');
  return readDatabaseConfig({ ...env, DB_USER: user, DB_PASSWORD: password });
}

export function readFirebaseConfig(env, nodeEnv) {
  const projectId = required(env, 'FIREBASE_PROJECT_ID');
  const emulatorHost = env.FIREBASE_AUTH_EMULATOR_HOST;
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId)) {
    throw new Error('FIREBASE_PROJECT_ID must be a valid Firebase project ID.');
  }
  if (emulatorHost !== undefined) {
    if (nodeEnv === 'production') throw new Error('Firebase Auth Emulator is disabled in production.');
    const host = /^(localhost|127\.0\.0\.1|\[::1\]):(\d+)$/.exec(emulatorHost);
    if (!projectId.startsWith('demo-') || !host) {
      throw new Error('Firebase Auth Emulator requires a loopback host and a demo- project.');
    }
    integer(host[2], 'FIREBASE_AUTH_EMULATOR_HOST port', 1, 65535);
    if (env.GOOGLE_APPLICATION_CREDENTIALS) {
      throw new Error('Remove GOOGLE_APPLICATION_CREDENTIALS when using the emulator.');
    }
  } else if (projectId.startsWith('demo-')) {
    throw new Error('A demo- project requires the Firebase Auth Emulator.');
  }
  return { projectId, emulatorHost };
}

export function readConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development';
  if (!['development', 'test', 'production'].includes(nodeEnv)) {
    throw new Error('NODE_ENV must be development, test, or production.');
  }
  const firebase = readFirebaseConfig(env, nodeEnv);
  const appOrigin = required(env, 'APP_ORIGIN');
  const origin = URL.parse(appOrigin);
  if (!origin || origin.origin !== appOrigin || !['http:', 'https:'].includes(origin.protocol)) {
    throw new Error('APP_ORIGIN must be an exact HTTP or HTTPS origin, without a trailing slash.');
  }
  if (origin.protocol !== 'https:' && (nodeEnv === 'production' || !isLoopback(origin.hostname))) {
    throw new Error('APP_ORIGIN must use HTTPS outside local development or testing.');
  }
  const database = readDatabaseConfig(env);
  if (firebase.emulatorHost && (!isLoopback(origin.hostname) || !isLoopback(database.host))) {
    throw new Error('Emulator mode requires a loopback app origin and MySQL host.');
  }
  return {
    nodeEnv,
    port: integer(env.PORT || '3000', 'PORT', 1, 65535),
    appOrigin,
    secureCookies: origin.protocol === 'https:',
    sessionTtlMinutes: integer(env.SESSION_TTL_MINUTES || '120', 'SESSION_TTL_MINUTES', 1, 1440),
    firebase,
    database,
  };
}
