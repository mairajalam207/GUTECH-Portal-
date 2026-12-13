import express, { Router } from 'express';
import {
  deleteStudentProfilePhoto,
  getStudentProfile,
  getStudentProfilePhoto,
  saveStudentProfilePhoto,
} from '../db/studentProfiles.js';
import { ApiError } from '../middleware/apiErrors.js';
import { queryRecords, requireRecordPermission } from '../middleware/recordAccess.js';
import { requireEmptyBody } from '../middleware/requestValidation.js';
import { requireSession } from '../middleware/requireSession.js';

export const MAX_PROFILE_PHOTO_BYTES = 2 * 1024 * 1024;
export const ALLOWED_PROFILE_PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function detectImageMime(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89
    && buffer[1] === 0x50
    && buffer[2] === 0x4e
    && buffer[3] === 0x47
    && buffer[4] === 0x0d
    && buffer[5] === 0x0a
    && buffer[6] === 0x1a
    && buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  // WebP: RIFF....WEBP
  if (
    buffer[0] === 0x52
    && buffer[1] === 0x49
    && buffer[2] === 0x46
    && buffer[3] === 0x46
    && buffer[8] === 0x57
    && buffer[9] === 0x45
    && buffer[10] === 0x42
    && buffer[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

function readDeclaredImageMime(req) {
  const raw = req.get('content-type');
  if (!raw) return null;
  const mime = raw.split(';')[0].trim().toLowerCase();
  return ALLOWED_PROFILE_PHOTO_TYPES.has(mime) ? mime : null;
}

function requireStudentProfileAccess(req, res, next) {
  const { context } = req.portalSession;
  if (context.role !== 'student' || context.audience !== 'student') {
    throw new ApiError('ACCESS_DENIED');
  }
  next();
}

function validatePhotoUploadHeaders(req, res, next) {
  const mime = readDeclaredImageMime(req);
  if (!mime) return next(new ApiError('UNSUPPORTED_IMAGE_TYPE'));
  const lengthHeader = req.get('content-length');
  if (lengthHeader !== undefined) {
    if (!/^\d+$/.test(lengthHeader.trim())) return next(new ApiError('INVALID_INPUT'));
    if (Number(lengthHeader.trim()) > MAX_PROFILE_PHOTO_BYTES) {
      return next(new ApiError('PHOTO_TOO_LARGE'));
    }
  }
  req.declaredPhotoMime = mime;
  next();
}

export function studentProfileRoutes(config, dependencies) {
  const { pool } = dependencies;
  const router = Router();
  const authorize = [
    requireSession(config, dependencies),
    requireRecordPermission('student', 'student:records:read'),
    requireStudentProfileAccess,
  ];
  const parsePhotoBody = express.raw({
    type: () => true,
    limit: MAX_PROFILE_PHOTO_BYTES,
    inflate: false,
  });

  router.get('/', authorize, async (req, res) => {
    const { profileId } = req.portalSession.context;
    const profile = await queryRecords(() => getStudentProfile(pool, profileId));
    if (!profile) throw new ApiError('NOT_FOUND');
    res.json(profile);
  });

  router.get('/photo', authorize, async (req, res) => {
    const { profileId } = req.portalSession.context;
    const photo = await queryRecords(() => getStudentProfilePhoto(pool, profileId));
    if (!photo) throw new ApiError('NOT_FOUND');
    res.set({
      'Content-Type': photo.mimeType,
      'Content-Length': String(photo.imageData.length),
      'Content-Security-Policy': "default-src 'none'",
    });
    res.status(200).send(photo.imageData);
  });

  router.put('/photo', authorize, validatePhotoUploadHeaders, parsePhotoBody, async (req, res) => {
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      throw new ApiError('INVALID_INPUT');
    }
    if (req.body.length > MAX_PROFILE_PHOTO_BYTES) {
      throw new ApiError('PHOTO_TOO_LARGE');
    }
    const detected = detectImageMime(req.body);
    if (!detected || detected !== req.declaredPhotoMime) {
      throw new ApiError('UNSUPPORTED_IMAGE_TYPE');
    }
    const profile = await queryRecords(() => saveStudentProfilePhoto(pool, req.portalSession, {
      mimeType: detected,
      imageData: req.body,
    }));
    res.json(profile);
  });

  router.delete('/photo', authorize, requireEmptyBody, async (req, res) => {
    const profile = await queryRecords(() => deleteStudentProfilePhoto(pool, req.portalSession));
    res.json(profile);
  });

  router.use((error, req, res, next) => {
    if (error?.type === 'entity.too.large') {
      return next(new ApiError('PHOTO_TOO_LARGE'));
    }
    next(error);
  });

  return router;
}
