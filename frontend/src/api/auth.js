import { portalRequest } from './portalRequest.js';

export function exchangeSession(idToken) {
  return portalRequest('/api/auth/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken }),
  });
}

export function getSession(signal) {
  return portalRequest('/api/me', { signal });
}

export function closeSession() {
  return portalRequest('/api/auth/session', { method: 'DELETE' });
}
