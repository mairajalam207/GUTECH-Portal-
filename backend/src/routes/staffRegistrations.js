import { Router } from 'express';
import {
  decideStaffRegistration,
  findStaffRegistration,
  listStaffRegistrations,
} from '../db/courseRegistrations.js';
import { ApiError } from '../middleware/apiErrors.js';
import { queryRecords, readRecordId, requireRecordPermission } from '../middleware/recordAccess.js';
import { requireJson, validateJson } from '../middleware/requestValidation.js';
import { requireSession } from '../middleware/requireSession.js';

const validateDecision = validateJson({
  decision: (value) => value === 'approved' || value === 'rejected',
  note: (value) => typeof value === 'string' && value.length <= 240,
});

export function staffRegistrationRoutes(config, dependencies) {
  const { pool } = dependencies;
  const router = Router();
  const authenticated = requireSession(config, dependencies);
  const canRead = requireRecordPermission('staff', 'staff:registrations:read');
  const canReview = requireRecordPermission('staff', 'staff:registrations:review');

  router.get('/', authenticated, canRead, async (req, res) => {
    const { profileId } = req.portalSession.context;
    res.json(await queryRecords(() => listStaffRegistrations(pool, profileId)));
  });

  router.get('/:id', authenticated, canRead, async (req, res) => {
    const { profileId } = req.portalSession.context;
    const registrationId = readRecordId(req.params.id);
    const registration = await queryRecords(() => findStaffRegistration(pool, profileId, registrationId));
    if (!registration) throw new ApiError('NOT_FOUND');
    res.json(registration);
  });

  router.put('/:id/decision', authenticated, canReview, requireJson, validateDecision, async (req, res) => {
    if (Object.keys(req.query).length) throw new ApiError('INVALID_INPUT');
    const registrationId = readRecordId(req.params.id);
    const { decision, note } = req.body;
    const updated = await queryRecords(() =>
      decideStaffRegistration(pool, req.portalSession, registrationId, { decision, note }),
    );
    res.json(updated);
  });

  return router;
}
