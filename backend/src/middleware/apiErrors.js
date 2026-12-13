const errors = {
  INVALID_INPUT: { status: 400, message: 'Check the request and try again.' },
  JSON_REQUIRED: { status: 400, message: 'Send the request as JSON.' },
  INVALID_ORIGIN: { status: 403, message: 'This request is not allowed.' },
  SIGN_IN_REQUIRED: { status: 401, message: 'Sign in to continue.' },
  INVALID_IDENTITY: { status: 401, message: 'Sign-in could not be verified. Sign in again.' },
  SESSION_EXPIRED: { status: 401, message: 'Your session expired. Sign in again.' },
  ACCOUNT_UNAVAILABLE: { status: 403, message: 'Your portal access is unavailable.' },
  ACCESS_DENIED: { status: 403, message: 'You do not have permission for this action.' },
  NOT_FOUND: { status: 404, message: 'The requested resource was not found.' },
  SIGN_IN_ALREADY_USED: { status: 409, message: 'This sign-in was already used. Sign in again.' },
  REVIEW_CONFLICT: { status: 409, message: 'This record has already been reviewed.' },
  CREDIT_LIMIT_EXCEEDED: { status: 400, message: 'Total credit hours cannot exceed 18 per semester.' },
  UNSPECIFIED_COURSE_CREDITS: { status: 400, message: 'Selected courses must have confirmed credit hours.' },
  DUPLICATE_COURSE_SELECTION: { status: 409, message: 'One or more selected courses are already active or approved.' },
  REGISTRATION_CONFLICT: { status: 409, message: 'This registration has already been decided.' },
  PHOTO_TOO_LARGE: { status: 413, message: 'Choose an image that is 2 MB or smaller.' },
  UNSUPPORTED_IMAGE_TYPE: { status: 415, message: 'Choose a valid PNG, JPEG, or WebP image.' },
  SERVICE_UNAVAILABLE: { status: 503, message: 'The service is unavailable. Try again shortly.' },
  INTERNAL_ERROR: { status: 500, message: 'Something went wrong. Try again shortly.' },
};

export class ApiError extends Error {
  constructor(code) {
    super(errors[code].message);
    this.code = code;
  }
}

export function sendApiError(error, req, res, next) {
  if (res.headersSent) {
    res.destroy();
    return;
  }
  let code = 'INTERNAL_ERROR';
  if (error instanceof ApiError) {
    code = error.code;
  } else if (
    (error instanceof URIError && error.status === 400)
    || ['entity.parse.failed', 'entity.too.large', 'request.size.invalid', 'request.aborted',
      'encoding.unsupported', 'charset.unsupported'].includes(error.type)
  ) {
    code = 'INVALID_INPUT';
  }
  const { status, message } = errors[code];
  // Request bodies, headers, paths, and exception text may contain private data.
  if (status >= 500) console.error('Portal API failure', { code, requestId: res.locals.requestId });
  res.set('Cache-Control', 'no-store').status(status).json({ error: { code, message } });
}
