import { Router } from 'express';
import { verifyFirebaseIdentity } from '../auth/firebaseIdentity.js';
import { createPortalSession, endPortalSession, readSessionDigest, sessionCookieName } from '../auth/portalSessions.js';
import { requireEmptyBody, requireJson, validateJson } from '../middleware/requestValidation.js';
import { requireSession } from '../middleware/requireSession.js';

export function authRoutes(config, dependencies) {
  const { auth, pool } = dependencies;
  const name = sessionCookieName(config.secureCookies);
  const cookie = { path: '/', httpOnly: true, sameSite: 'lax', secure: config.secureCookies };
  const router = Router();
  const exchangeInput = validateJson({
    idToken: (value) => typeof value === 'string' && value.length > 0 && value.length <= 12_000
      && value === value.trim(),
  });

  router.post('/auth/session', requireJson, exchangeInput, async (req, res) => {
    const identity = await verifyFirebaseIdentity(auth, config.firebase.projectId, req.body.idToken);
    const previous = readSessionDigest(req.get('Cookie'), name);
    const { secret, context } = await createPortalSession(pool, identity, previous, config.sessionTtlMinutes);
    res.cookie(name, secret, cookie).status(201).json(context);
  });

  router.delete('/auth/session', requireEmptyBody, async (req, res) => {
    await endPortalSession(pool, readSessionDigest(req.get('Cookie'), name));
    res.clearCookie(name, cookie).status(204).end();
  });

  router.get('/me', requireSession(config, dependencies), (req, res) => res.json(req.portalSession.context));
  return router;
}
