import { Router } from 'express';
import {
  createStudentRegistration,
  findStudentRegistration,
  listCourses,
  listStudentRegistrations,
  withdrawStudentRegistration,
} from '../db/courseRegistrations.js';
import { ApiError } from '../middleware/apiErrors.js';
import { queryRecords, readRecordId, requireRecordPermission } from '../middleware/recordAccess.js';
import { requireEmptyBody, requireJson, validateJson } from '../middleware/requestValidation.js';
import { requireSession } from '../middleware/requireSession.js';

function requireStudentRole(req, res, next) {
  const { context } = req.portalSession;
  if (context.role !== 'student' || context.audience !== 'student') {
    throw new ApiError('ACCESS_DENIED');
  }
  next();
}

function isValidCourseId(value) {
  return Number.isInteger(value) && value >= 1 && value <= 4_294_967_295;
}

const validateCreateRegistration = validateJson({
  semester: (value) => Number.isInteger(value) && value >= 1 && value <= 8,
  courseIds: (value) => Array.isArray(value)
    && value.length >= 1
    && value.length <= 60
    && value.every(isValidCourseId),
});

export function studentCourseRoutes(config, dependencies) {
  const { pool } = dependencies;
  const router = Router();
  const authorize = [
    requireSession(config, dependencies),
    requireRecordPermission('student', 'student:courses:register'),
    requireStudentRole,
  ];

  router.get('/courses', authorize, async (req, res) => {
    res.json(await queryRecords(() => listCourses(pool)));
  });

  router.get('/registrations', authorize, async (req, res) => {
    const { profileId } = req.portalSession.context;
    res.json(await queryRecords(() => listStudentRegistrations(pool, profileId)));
  });

  router.get('/registrations/:id', authorize, async (req, res) => {
    const { profileId } = req.portalSession.context;
    const registrationId = readRecordId(req.params.id);
    const registration = await queryRecords(() => findStudentRegistration(pool, profileId, registrationId));
    if (!registration) throw new ApiError('NOT_FOUND');
    res.json(registration);
  });

  router.post(
    '/registrations',
    authorize,
    requireJson,
    validateCreateRegistration,
    async (req, res) => {
      if (Object.keys(req.query).length) throw new ApiError('INVALID_INPUT');
      const { semester, courseIds } = req.body;
      const registration = await queryRecords(() =>
        createStudentRegistration(pool, req.portalSession, { semester, courseIds }),
      );
      res.status(201).json(registration);
    },
  );

  router.delete('/registrations/:id', authorize, requireEmptyBody, async (req, res) => {
    if (Object.keys(req.query).length) throw new ApiError('INVALID_INPUT');
    const registrationId = readRecordId(req.params.id);
    await queryRecords(() => withdrawStudentRegistration(pool, req.portalSession, registrationId));
    res.sendStatus(204);
  });

  return router;
}
