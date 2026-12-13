import { createHash, randomBytes } from 'node:crypto';
import { ApiError } from '../middleware/apiErrors.js';
import { getProfileContext } from '../db/access.js';
import { lockProfileByFirebaseUid } from '../db/profiles.js';
import { hasUsedSignIn, insertSession, revokeSession } from '../db/sessions.js';
import { requireRecentAuthTime } from './firebaseIdentity.js';

export function sessionCookieName(secureCookies) {
  return secureCookies ? '__Host-gu_tech_session' : 'gu_tech_session';
}

export function readSessionDigest(cookieHeader = '', cookieName) {
  const cookies = cookieHeader.split(';').map((cookie) => cookie.trim());
  const matches = cookies.filter((cookie) => cookie.startsWith(`${cookieName}=`));
  if (matches.length !== 1) return null;
  const value = matches[0].slice(cookieName.length + 1);
  if (!/^[A-Za-z0-9_-]{43}$/.test(value)) return null;
  const secret = Buffer.from(value, 'base64url');
  if (secret.toString('base64url') !== value) return null;
  return hashSecret(secret);
}

function hashSecret(bytes) {
  return createHash('sha256').update(bytes).digest();
}

export async function createPortalSession(pool, identity, oldDigest, ttlMinutes) {
  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const profile = await lockProfileByFirebaseUid(connection, identity.uid);
    if (profile?.status !== 'active') throw new ApiError('ACCOUNT_UNAVAILABLE');
    const context = await getProfileContext(connection, profile.id);
    if (!context) throw new ApiError('ACCOUNT_UNAVAILABLE');

    // Serialize exchanges for this profile and check freshness again after acquiring the lock.
    requireRecentAuthTime(identity.authTime);
    if (await hasUsedSignIn(connection, profile.id, identity.authTime)) {
      throw new ApiError('SIGN_IN_ALREADY_USED');
    }
    const bytes = randomBytes(32);
    await insertSession(connection, profile.id, identity.authTime, hashSecret(bytes), ttlMinutes);
    if (oldDigest) await revokeSession(connection, oldDigest);
    await connection.commit();
    return { secret: bytes.toString('base64url'), context };
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch {
        connection.destroy();
        connection = undefined;
      }
    }
    if (error instanceof ApiError) throw error;
    throw new ApiError('SERVICE_UNAVAILABLE');
  } finally {
    connection?.release();
  }
}

export async function endPortalSession(pool, digest) {
  if (!digest) return;
  try {
    await revokeSession(pool, digest);
  } catch {
    throw new ApiError('SERVICE_UNAVAILABLE');
  }
}
