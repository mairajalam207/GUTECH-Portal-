import { ApiError } from './apiErrors.js';

const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);

export function requireMutationOrigin(appOrigin) {
  return (req, res, next) => {
    if (!safeMethods.has(req.method) && req.get('Origin') !== appOrigin) {
      return next(new ApiError('INVALID_ORIGIN'));
    }
    next();
  };
}

export function requireJson(req, res, next) {
  if (!req.is('application/json')) return next(new ApiError('JSON_REQUIRED'));
  next();
}

export function validateJson(fields) {
  return (req, res, next) => {
    const { body } = req;
    const entries = Object.entries(fields);
    if (!body || typeof body !== 'object' || Array.isArray(body)
      || Object.keys(body).length !== entries.length
      || entries.some(([name, isValid]) => !Object.hasOwn(body, name) || !isValid(body[name]))) {
      return next(new ApiError('INVALID_INPUT'));
    }
    next();
  };
}

export function requireEmptyBody(req, res, next) {
  if (req.get('Transfer-Encoding') || Number(req.get('Content-Length') || 0) !== 0) {
    return next(new ApiError('INVALID_INPUT'));
  }
  next();
}
