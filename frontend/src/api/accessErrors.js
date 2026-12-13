const credentialErrors = new Set([
  'auth/invalid-credential', 'auth/invalid-login-credentials', 'auth/user-disabled',
  'auth/user-not-found', 'auth/wrong-password', 'auth/invalid-email',
]);

export const accountHelp = 'Contact the demo coordinator for help with your portal access.';

export function signInMessage(error) {
  if (credentialErrors.has(error.code)) {
    return 'The email or password could not be verified. Check your details and try again.';
  }
  if (error.status === 409 || error.status === 401) return 'This sign-in could not be used. Sign in again.';
  if (error.code === 'auth/too-many-requests') return 'Too many sign-in attempts. Wait a moment and try again.';
  return 'Sign-in is unavailable. Try again shortly.';
}

export function sessionFailure(error) {
  if (error.status === 401) return { status: 'signed-out', expired: error.code === 'SESSION_EXPIRED' };
  if (error.code === 'ACCOUNT_UNAVAILABLE') return { status: 'account-unavailable' };
  if (error.status === 503) return { status: 'unavailable' };
  return null;
}
