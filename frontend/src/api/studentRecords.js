import { portalRequest } from './portalRequest.js';

export function listStudentRecords(signal) {
  return portalRequest('/api/student/records', { signal });
}
