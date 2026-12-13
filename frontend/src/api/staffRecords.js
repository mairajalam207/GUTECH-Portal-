import { portalRequest } from './portalRequest.js';

export function listStaffRecords(signal) {
  return portalRequest('/api/staff/records', { signal });
}

export function reviewStaffRecord(recordId, signal) {
  return portalRequest(`/api/staff/records/${recordId}/review`, { method: 'PUT', signal });
}
