import { Link, Navigate } from 'react-router-dom';
import { accountHelp } from '../api/accessErrors.js';
import StatusMessage from '../components/StatusMessage.jsx';
import AccessError from '../pages/AccessError.jsx';
import { portalPath, useSession } from './SessionProvider.jsx';

export function SessionFeedback() {
  const { status, recheck, signOut } = useSession();
  if (status === 'checking') return <StatusMessage>Checking your session…</StatusMessage>;
  if (status === 'signing-out') return <StatusMessage>Signing out…</StatusMessage>;
  if (status === 'sign-out-error') {
    return (
      <AccessError title="Unable to sign out"
        action={<button type="button" onClick={signOut}>Retry sign-out</button>}>
        Sign-out could not be confirmed. Try again to end your session.
      </AccessError>
    );
  }
  if (status === 'account-unavailable') {
    return (
      <AccessError title="Account unavailable" action={<Link to="/sign-in">Back to sign in</Link>}>
        {accountHelp}
      </AccessError>
    );
  }
  return (
    <AccessError title="Portal unavailable" action={<button type="button" onClick={recheck}>Retry</button>}>
      The portal is unavailable. Try again shortly.
    </AccessError>
  );
}

export default function RequirePortal({ audience, children }) {
  const { status, user, expired } = useSession();
  if (status === 'signed-out') {
    return <Navigate to="/sign-in" state={{ expired, signInRequired: true }} replace />;
  }
  if (status !== 'authenticated') return <SessionFeedback />;
  if (user.audience !== audience) {
    return (
      <AccessError title="Access denied" action={
        <Link to={portalPath(user.audience)}>
          {user.audience === 'student' ? 'Student portal' : 'Staff dashboard'}
        </Link>
      }>
        This portal is unavailable to your account.
      </AccessError>
    );
  }
  return children;
}
