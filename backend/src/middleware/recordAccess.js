import { ApiError } from './apiErrors.js';

export function requireRecordPermission(audience, permission) {
  return (req, res, next) => {
    const { context } = req.portalSession;
    if (context.audience !== audience || !context.capabilities.includes(permission)) {
      throw new ApiError('ACCESS_DENIED');
    }
    next();
  };
}

export function readRecordId(value) {
  const id = Number(value);
  if (!/^[1-9]\d{0,9}$/.test(value) || id > 4_294_967_295) {
    throw new ApiError('INVALID_INPUT');
  }
  return id;
}

export async function queryRecords(query) {
  try {
    return await query();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError('SERVICE_UNAVAILABLE');
  }
}
