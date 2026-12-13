import { firebaseSessionError } from '../auth/firebaseIdentity.js';
import { endPortalSession, readSessionDigest, sessionCookieName } from '../auth/portalSessions.js';
import { getLiveSessionContext } from '../db/access.js';
import { findSession } from '../db/sessions.js';
import { ApiError } from './apiErrors.js';

function requireLiveSession(session) {
  if (!session || session.revokedAt) throw new ApiError('SIGN_IN_REQUIRED');
  if (Number(session.expired)) throw new ApiError('SESSION_EXPIRED');
}

export function requireSession(config, { pool, auth }) {
  const name = sessionCookieName(config.secureCookies);
  return async (req, res, next) => {
    const digest = readSessionDigest(req.get('Cookie'), name);
    if (!digest) throw new ApiError('SIGN_IN_REQUIRED');
    try {
      const session = await findSession(pool, digest);
      requireLiveSession(session);
      const identityError = session.profileStatus === 'active'
        ? await firebaseSessionError(auth, session.firebaseUid, Number(session.authTime))
        : 'ACCOUNT_UNAVAILABLE';
      if (identityError) {
        await endPortalSession(pool, digest);
        throw new ApiError(identityError);
      }
      // Recheck the live database state after the provider lookup.
      const context = await getLiveSessionContext(pool, session);
      if (!context) {
        // Distinguish expiry or revocation during the lookup from a missing role.
        const current = await findSession(pool, digest);
        requireLiveSession(current);
        if (current.firebaseUid !== session.firebaseUid) throw new ApiError('SIGN_IN_REQUIRED');
        await endPortalSession(pool, digest);
        throw new ApiError('ACCOUNT_UNAVAILABLE');
      }
      req.portalSession = { id: session.id, context };
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError('SERVICE_UNAVAILABLE');
    }
    next();
  };
}
