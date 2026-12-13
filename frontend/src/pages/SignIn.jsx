import { useEffect, useRef, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { accountHelp, signInMessage } from '../api/accessErrors.js';
import { SessionFeedback } from '../auth/RequirePortal.jsx';
import { portalPath, useSession } from '../auth/SessionProvider.jsx';
import FormField from '../components/FormField.jsx';
import { BrandMark } from '../components/Icons.jsx';
import StatusMessage from '../components/StatusMessage.jsx';
import AccessError from './AccessError.jsx';

export default function SignIn() {
  const { status, user, expired, signIn } = useSession();
  const { state } = useLocation();
  const [errors, setErrors] = useState({});
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState('');
  const [accountUnavailable, setAccountUnavailable] = useState(false);
  const [returnToForm, setReturnToForm] = useState(false);
  const heading = useRef(null);
  const shouldFocus = Boolean(state?.signInRequired || expired || returnToForm);
  useEffect(() => {
    if (shouldFocus && status === 'signed-out' && !accountUnavailable) heading.current?.focus();
  }, [shouldFocus, status, accountUnavailable]);

  if (status === 'authenticated') return <Navigate to={portalPath(user.audience)} replace />;
  if (status !== 'signed-out') return <div className="public-card"><SessionFeedback /></div>;
  if (accountUnavailable) {
    return (
      <div className="public-card">
        <AccessError title="Account unavailable" action={
          <button type="button" onClick={() => { setAccountUnavailable(false); setReturnToForm(true); }}>
            Back to sign in
          </button>
        }>
          {accountHelp}
        </AccessError>
      </div>
    );
  }

  async function submit(event) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const email = form.elements.email.value.trim();
    const password = form.elements.password.value;
    const problems = {};
    if (!email || form.elements.email.validity.typeMismatch) problems.email = 'Enter a valid email address.';
    if (!password) problems.password = 'Enter your password.';
    setErrors(problems);
    setFailure('');
    if (Object.keys(problems).length) {
      form.elements[Object.keys(problems)[0]].focus();
      return;
    }
    form.elements.password.value = '';
    setPending(true);
    try {
      await signIn(email, password);
    } catch (error) {
      if (error.code === 'ACCOUNT_UNAVAILABLE') setAccountUnavailable(true);
      else setFailure(signInMessage(error));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="auth-split">
      <div className="auth-hero">
        <p className="auth-hero__kicker">GU-Tech university portal</p>
        <h1 className="auth-hero__title">Your academic journey starts here.</h1>
        <p className="auth-hero__description">
          Manage course registration, academic records, and department approvals for
          Ghazali University School of Technology from one focused portal.
        </p>
      </div>

      <section aria-labelledby="sign-in-heading" className="auth-card">
        <div className="auth-card__top">
          <span className="auth-card__badge">Welcome</span>
          <span className="auth-card__audience">Students &amp; staff</span>
        </div>

        <h2 id="sign-in-heading" tabIndex={-1} ref={heading} className="auth-card__title">
          Sign in to your portal
        </h2>
        <p className="auth-card__subtitle">
          Use your university email and password to continue securely.
        </p>

        <div className="auth-card__institution">
          <span className="auth-card__emblem" aria-hidden="true">
            <BrandMark size={18} />
          </span>
          <div className="auth-card__institution-copy">
            <span className="auth-card__institution-name">Ghazali University School of Technology</span>
            <span className="auth-card__institution-meta">Authorized GU-Tech account required</span>
          </div>
        </div>

        <div className="auth-card__messages">
          {state?.signedOut && <StatusMessage tone="success">You signed out.</StatusMessage>}
          {(expired || state?.expired) && <StatusMessage>Your session expired. Sign in again.</StatusMessage>}
        </div>

        <form className="sign-in-form" noValidate onSubmit={submit}>
          <FormField
            label="Email"
            name="email"
            type="email"
            autoComplete="username"
            placeholder="you@portal.example.test"
            required
            maxLength={254}
            error={errors.email}
          />
          <FormField
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            error={errors.password}
          />
          <button type="submit" className="auth-card__submit" disabled={pending}>
            Sign in
          </button>
        </form>

        <div className="auth-card__feedback">
          {pending && <StatusMessage>Signing in…</StatusMessage>}
          {failure && <StatusMessage tone="error">{failure}</StatusMessage>}
        </div>

        <p className="auth-card__footnote">
          Role-based access opens your Student portal or Staff dashboard directly after sign-in.
        </p>
      </section>
    </div>
  );
}
