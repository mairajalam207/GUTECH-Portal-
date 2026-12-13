import { Router } from 'express';
import { findStaffRecord, listStaffRecords, reviewStaffRecord } from '../db/staffRecords.js';
import { ApiError } from '../middleware/apiErrors.js';
import { queryRecords, readRecordId, requireRecordPermission } from '../middleware/recordAccess.js';
import { requireEmptyBody } from '../middleware/requestValidation.js';
import { requireSession } from '../middleware/requireSession.js';

export function staffRecordRoutes(config, dependencies) {
  const { pool } = dependencies;
  const router = Router();
  const authenticated = requireSession(config, dependencies);
  const canRead = requireRecordPermission('staff', 'staff:records:read');
  const canReview = requireRecordPermission('staff', 'staff:records:review');

  router.get('/', authenticated, canRead, async (req, res) => {
    const { profileId } = req.portalSession.context;
    res.json(await queryRecords(() => listStaffRecords(pool, profileId)));
  });
  router.get('/:id', authenticated, canRead, async (req, res) => {
    const { profileId } = req.portalSession.context;
    const recordId = readRecordId(req.params.id);
    const record = await queryRecords(() => findStaffRecord(pool, profileId, recordId));
    if (!record) throw new ApiError('NOT_FOUND');
    res.json(record);
  });
  router.put('/:id/review', authenticated, canReview, requireEmptyBody, async (req, res) => {
    if (Object.keys(req.query).length) throw new ApiError('INVALID_INPUT');
    const recordId = readRecordId(req.params.id);
    await queryRecords(() => reviewStaffRecord(pool, req.portalSession, recordId));
    res.sendStatus(204);
  });
  return router;
}
