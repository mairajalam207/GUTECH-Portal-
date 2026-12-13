import { Router } from 'express';
import { findStudentRecord, listStudentRecords } from '../db/studentRecords.js';
import { ApiError } from '../middleware/apiErrors.js';
import { queryRecords, readRecordId, requireRecordPermission } from '../middleware/recordAccess.js';
import { requireSession } from '../middleware/requireSession.js';

export function studentRecordRoutes(config, dependencies) {
  const { pool } = dependencies;
  const router = Router();
  const authorize = [requireSession(config, dependencies), requireRecordPermission('student', 'student:records:read')];

  router.get('/', authorize, async (req, res) => {
    const { profileId } = req.portalSession.context;
    res.json(await queryRecords(() => listStudentRecords(pool, profileId)));
  });
  router.get('/:id', authorize, async (req, res) => {
    const { profileId } = req.portalSession.context;
    const recordId = readRecordId(req.params.id);
    const record = await queryRecords(() => findStudentRecord(pool, profileId, recordId));
    if (!record) throw new ApiError('NOT_FOUND');
    res.json(record);
  });
  return router;
}
