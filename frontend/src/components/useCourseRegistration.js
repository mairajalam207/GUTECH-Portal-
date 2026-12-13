import { useCallback, useEffect, useState } from 'react';
import {
  listAvailableCourses,
  listStaffRegistrations,
  listStudentRegistrations,
} from '../api/courseRegistrations.js';
import { useSession } from '../auth/SessionProvider.jsx';

const deniedStudent = { status: 'denied', courses: [], registrations: [] };
const deniedStaff = { status: 'denied', registrations: [] };

export function useStudentCourseWorkspace(enabled) {
  const { handleAccessError } = useSession();
  const [refreshTick, setRefreshTick] = useState(0);
  const [state, setState] = useState({ status: 'loading', courses: [], registrations: [] });

  const reload = useCallback(() => {
    setRefreshTick((tick) => tick + 1);
  }, []);

  useEffect(() => {
    if (!enabled) {
      setState(deniedStudent);
      return undefined;
    }

    let active = true;
    const controller = new AbortController();
    setState((current) => (current.status === 'denied' ? { status: 'loading', courses: [], registrations: [] } : current));

    queueMicrotask(() => {
      if (!active || controller.signal.aborted) return;
      Promise.all([
        listAvailableCourses(controller.signal),
        listStudentRegistrations(controller.signal),
      ])
        .then(([courses, registrations]) => {
          if (!active || controller.signal.aborted) return;
          setState({ status: 'ready', courses, registrations });
        })
        .catch((error) => {
          if (!active || controller.signal.aborted) return;
          if ((error?.status === 401 || error?.code === 'ACCOUNT_UNAVAILABLE') && handleAccessError(error)) return;
          setState({
            status: error?.status === 403 ? 'denied' : 'error',
            courses: [],
            registrations: [],
          });
        });
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [enabled, refreshTick, handleAccessError]);

  return { ...(enabled ? state : deniedStudent), reload };
}

export function useStaffRegistrations(enabled) {
  const { handleAccessError } = useSession();
  const [refreshTick, setRefreshTick] = useState(0);
  const [state, setState] = useState({ status: 'loading', registrations: [] });

  const reload = useCallback(() => {
    setRefreshTick((tick) => tick + 1);
  }, []);

  useEffect(() => {
    if (!enabled) {
      setState(deniedStaff);
      return undefined;
    }

    let active = true;
    const controller = new AbortController();
    setState((current) => (current.status === 'denied' ? { status: 'loading', registrations: [] } : current));

    queueMicrotask(() => {
      if (!active || controller.signal.aborted) return;
      listStaffRegistrations(controller.signal)
        .then((registrations) => {
          if (!active || controller.signal.aborted) return;
          setState({ status: 'ready', registrations });
        })
        .catch((error) => {
          if (!active || controller.signal.aborted) return;
          if ((error?.status === 401 || error?.code === 'ACCOUNT_UNAVAILABLE') && handleAccessError(error)) return;
          setState({
            status: error?.status === 403 ? 'denied' : 'error',
            registrations: [],
          });
        });
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [enabled, refreshTick, handleAccessError]);

  return { ...(enabled ? state : deniedStaff), reload };
}
