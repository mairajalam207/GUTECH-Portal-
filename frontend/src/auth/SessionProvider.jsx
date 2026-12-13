import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { closeSession, getSession } from '../api/auth.js';
import { sessionFailure } from '../api/accessErrors.js';
import { openSession } from './firebaseClient.js';

const SessionContext = createContext(null);
const sessionEvent = 'gu-tech-portal:sign-out';
const checking = { status: 'checking' };

function sameUser(left, right) {
  if (left === right) return true;
  if (!left || !right) return false;
  return left.profileId === right.profileId
    && left.displayName === right.displayName
    && left.audience === right.audience
    && left.role === right.role
    && left.capabilities?.length === right.capabilities?.length
    && left.capabilities.every((cap, index) => cap === right.capabilities[index]);
}

export function portalPath(audience) {
  return audience === 'student' ? '/student' : '/staff';
}

export function useSession() {
  return useContext(SessionContext);
}

export default function SessionProvider({ children }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [snapshot, setSnapshot] = useState(checking);
  const request = useRef(null);
  const pendingRecheck = useRef(false);
  const action = useRef(null);
  const tabChannel = useRef(null);

  const status = snapshot.status === 'signed-out-redirect'
    ? (pathname === '/sign-in' ? { status: 'signed-out' } : checking)
    : snapshot;

  const recheck = useCallback(async () => {
    if (action.current) return;
    if (request.current) {
      pendingRecheck.current = true;
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    // Keep authenticated views mounted during background revalidation so active UI state
    // (such as a selected file input or preview) is preserved while the session remains valid.
    setSnapshot((current) => (current.status === 'authenticated' || current.status === 'signed-out'
      ? current : checking));
    try {
      const user = await getSession(controller.signal);
      if (controller.signal.aborted) return;
      setSnapshot((current) => (current.status === 'authenticated' && sameUser(current.user, user)
        ? current : { status: 'authenticated', user }));
    } catch (error) {
      if (controller.signal.aborted) return;
      setSnapshot(sessionFailure(error) ?? { status: 'unavailable' });
    } finally {
      if (request.current === controller) {
        request.current = null;
        if (pendingRecheck.current && !controller.signal.aborted && !action.current) {
          pendingRecheck.current = false;
          recheck();
        }
      }
    }
  }, []);

  const handleAccessError = useCallback((error) => {
    const failure = sessionFailure(error);
    if (!failure) return false;
    pendingRecheck.current = false;
    request.current?.abort();
    setSnapshot(failure);
    return true;
  }, []);

  useEffect(() => {
    if (snapshot.status === 'signed-out-redirect' && pathname === '/sign-in') {
      setSnapshot({ status: 'signed-out' });
    }
  }, [snapshot.status, pathname]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) recheck();
    });
    const hide = () => {
      pendingRecheck.current = false;
      request.current?.abort();
      if (!action.current) {
        flushSync(() => setSnapshot((current) => current.status === 'authenticated' ? checking : current));
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') recheck();
    };
    const onFocus = () => { if (document.visibilityState === 'visible') recheck(); };
    const onPageShow = (event) => { if (event.persisted) recheck(); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      active = false;
      pendingRecheck.current = false;
      request.current?.abort();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [recheck]);

  useEffect(() => {
    const signedOutElsewhere = () => {
      if (action.current === 'sign-in' || action.current === 'sign-out') return;
      action.current = null;
      pendingRecheck.current = false;
      request.current?.abort();
      setSnapshot({ status: 'signed-out' });
    };
    if (typeof BroadcastChannel === 'function') {
      const channel = new BroadcastChannel(sessionEvent);
      tabChannel.current = channel;
      channel.onmessage = (event) => { if (event.data === 'signed-out') signedOutElsewhere(); };
      return () => {
        tabChannel.current = null;
        channel.close();
      };
    }
    const onStorage = (event) => { if (event.key === sessionEvent) signedOutElsewhere(); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  async function signIn(email, password) {
    if (action.current) return;
    action.current = 'sign-in';
    pendingRecheck.current = false;
    request.current?.abort();
    try {
      const user = await openSession(email, password);
      setSnapshot({ status: 'authenticated', user });
    } finally {
      action.current = null;
    }
  }

  async function signOut() {
    if (action.current === 'sign-out') return;
    action.current = 'sign-out';
    pendingRecheck.current = false;
    request.current?.abort();
    setSnapshot({ status: 'signing-out' });
    try {
      await closeSession();
    } catch {
      action.current = 'retry-sign-out';
      setSnapshot({ status: 'sign-out-error' });
      return;
    }
    action.current = null;
    // Keep the protected route hidden until /sign-in commits so RequirePortal does not
    // overwrite the signedOut confirmation state with an unauthenticated redirect.
    setSnapshot({ status: 'signed-out-redirect' });
    if (tabChannel.current) tabChannel.current.postMessage('signed-out');
    else {
      try { localStorage.setItem(sessionEvent, crypto.randomUUID()); }
      catch { /* The next server recheck also ends access in other tabs. */ }
    }
    navigate('/sign-in', { replace: true, state: { signedOut: true } });
  }

  return (
    <SessionContext.Provider value={{ ...status, recheck, signIn, signOut, handleAccessError }}>
      {children}
    </SessionContext.Provider>
  );
}
