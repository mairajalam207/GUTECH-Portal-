import { useCallback, useEffect, useState } from 'react';
import { getStudentProfile } from '../api/studentProfile.js';
import { useSession } from '../auth/SessionProvider.jsx';

const loading = { status: 'loading', profile: null };
const denied = { status: 'denied', profile: null };

export function useStudentProfile(enabled = true) {
  const { handleAccessError } = useSession();
  const [state, setState] = useState(loading);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let controller = null;
    queueMicrotask(() => {
      if (!active) return;
      controller = new AbortController();
      getStudentProfile(controller.signal).then((profile) => {
        if (active && !controller.signal.aborted) setState({ status: 'ready', profile });
      }).catch((error) => {
        if (!active || controller.signal.aborted) return;
        if (handleAccessError(error)) return;
        setState({ status: error.status === 403 ? 'denied' : 'error', profile: null });
      });
    });
    return () => {
      active = false;
      controller?.abort();
    };
  }, [attempt, enabled, handleAccessError]);

  const setProfile = useCallback((profile) => {
    setState({ status: 'ready', profile });
  }, []);

  const reload = useCallback(() => {
    setState((current) => ({ status: 'loading', profile: current.profile }));
    setAttempt((previous) => previous + 1);
  }, []);

  return { ...(enabled ? state : denied), setProfile, reload };
}
