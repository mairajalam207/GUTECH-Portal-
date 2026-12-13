import { ApiError } from '../middleware/apiErrors.js';

export const exchangeWindowSeconds = 300;
const identityErrors = new Set([
  'auth/argument-error', 'auth/invalid-argument', 'auth/invalid-id-token', 'auth/id-token-expired',
  'auth/id-token-revoked',
]);

export function requireRecentAuthTime(authTime) {
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(authTime) || authTime > now || authTime <= now - exchangeWindowSeconds) {
    throw new ApiError('INVALID_IDENTITY');
  }
}

export async function verifyFirebaseIdentity(auth, projectId, token) {
  let identity;
  try {
    identity = await auth.verifyIdToken(token, true);
  } catch (error) {
    // The Admin SDK checks the account only after verifying the token.
    if (['auth/user-disabled', 'auth/user-not-found'].includes(error.code)) {
      throw new ApiError('ACCOUNT_UNAVAILABLE');
    }
    throw new ApiError(identityErrors.has(error.code) ? 'INVALID_IDENTITY' : 'SERVICE_UNAVAILABLE');
  }
  if (identity.aud !== projectId || identity.iss !== `https://securetoken.google.com/${projectId}`
    || typeof identity.uid !== 'string' || !identity.uid || identity.uid.length > 128) {
    throw new ApiError('INVALID_IDENTITY');
  }
  requireRecentAuthTime(identity.auth_time);
  return { uid: identity.uid, authTime: identity.auth_time };
}

export async function firebaseSessionError(auth, uid, authTime) {
  let account;
  try {
    account = await auth.getUser(uid);
  } catch (error) {
    if (error.code === 'auth/user-not-found') return 'ACCOUNT_UNAVAILABLE';
    throw new ApiError('SERVICE_UNAVAILABLE');
  }
  if (account.disabled) return 'ACCOUNT_UNAVAILABLE';
  if (account.uid !== uid) return 'SIGN_IN_REQUIRED';
  if (!account.tokensValidAfterTime) return null;
  const cutoff = Date.parse(account.tokensValidAfterTime);
  if (!Number.isFinite(cutoff)) throw new ApiError('SERVICE_UNAVAILABLE');
  return authTime * 1000 < cutoff ? 'SIGN_IN_REQUIRED' : null;
}
