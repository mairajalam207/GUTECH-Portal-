import { portalRequest } from './portalRequest.js';

export const MAX_PROFILE_PHOTO_BYTES = 2 * 1024 * 1024;
export const ACCEPTED_PROFILE_PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function getStudentProfile(signal) {
  return portalRequest('/api/student/profile', { signal });
}

export function uploadStudentProfilePhoto(file, signal) {
  return portalRequest('/api/student/profile/photo', {
    method: 'PUT',
    headers: { 'Content-Type': file.type },
    body: file,
    signal,
  });
}

export function removeStudentProfilePhoto(signal) {
  return portalRequest('/api/student/profile/photo', {
    method: 'DELETE',
    signal,
  });
}

export function validateProfilePhotoFile(file) {
  if (!file) return 'Choose a PNG, JPEG, or WebP image first.';
  if (!ACCEPTED_PROFILE_PHOTO_TYPES.has(file.type)) {
    return 'Choose a PNG, JPEG, or WebP image.';
  }
  if (file.size <= 0) {
    return 'Selected file is empty. Choose a valid image.';
  }
  if (file.size > MAX_PROFILE_PHOTO_BYTES) {
    return 'Choose an image that is 2 MB or smaller.';
  }
  return null;
}

export function profilePhotoErrorMessage(error) {
  if (error?.code === 'PHOTO_TOO_LARGE' || error?.status === 413) {
    return 'Choose an image that is 2 MB or smaller.';
  }
  if (error?.code === 'UNSUPPORTED_IMAGE_TYPE' || error?.status === 415) {
    return 'Choose a valid PNG, JPEG, or WebP image.';
  }
  if (error?.code === 'ACCESS_DENIED' || error?.status === 403) {
    return 'Your account does not have permission to update this profile photo.';
  }
  if (error?.code === 'INVALID_INPUT' || error?.status === 400) {
    return 'Select a non-empty PNG, JPEG, or WebP image and try again.';
  }
  return 'The profile photo could not be updated. Try again shortly.';
}

export function formatPhotoSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatPhotoMimeLabel(mimeType) {
  if (mimeType === 'image/png') return 'PNG';
  if (mimeType === 'image/jpeg') return 'JPEG';
  if (mimeType === 'image/webp') return 'WebP';
  return 'Image';
}
