import { portalRequest } from './portalRequest.js';

export const MAX_SEMESTER_CREDITS = 18;

export function listAvailableCourses(signal) {
  return portalRequest('/api/student/courses', { signal });
}

export function listStudentRegistrations(signal) {
  return portalRequest('/api/student/registrations', { signal });
}

export function submitStudentRegistration({ semester, courseIds }, signal) {
  return portalRequest('/api/student/registrations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ semester, courseIds }),
    signal,
  });
}

export function withdrawStudentRegistration(registrationId, signal) {
  return portalRequest(`/api/student/registrations/${registrationId}`, {
    method: 'DELETE',
    signal,
  });
}

export function listStaffRegistrations(signal) {
  return portalRequest('/api/staff/registrations', { signal });
}

export function decideStaffRegistration(registrationId, { decision, note }, signal) {
  return portalRequest(`/api/staff/registrations/${registrationId}/decision`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ decision, note }),
    signal,
  });
}

export function registrationErrorMessage(error, fallback = 'The request could not be completed. Try again.') {
  const byCode = {
    CREDIT_LIMIT_EXCEEDED: `Total credit hours cannot exceed ${MAX_SEMESTER_CREDITS} per semester.`,
    UNSPECIFIED_COURSE_CREDITS: 'Courses without confirmed credit hours in the catalog cannot be registered.',
    DUPLICATE_COURSE_SELECTION: 'One or more selected courses are already pending approval or enrolled.',
    REGISTRATION_CONFLICT: 'This registration has already been decided or updated.',
    ACCESS_DENIED: 'You do not have permission for this registration action.',
    NOT_FOUND: 'This registration is no longer available.',
    INVALID_INPUT: 'Check the selected semester and courses and try again.',
    SERVICE_UNAVAILABLE: 'The course registration service is temporarily unavailable. Check backend database permissions or try again.',
  };
  if (error?.code && byCode[error.code]) return byCode[error.code];
  if (error?.status === 403) return byCode.ACCESS_DENIED;
  if (error?.status === 404) return byCode.NOT_FOUND;
  if (error?.status === 409) return byCode.REGISTRATION_CONFLICT;
  return fallback;
}
