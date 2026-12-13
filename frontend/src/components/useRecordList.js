import { useEffect, useState } from 'react';
import { useSession } from '../auth/SessionProvider.jsx';

const loading = { status: 'loading' };
const denied = { status: 'denied' };

export function useRecordList(fetchRecords, permitted) {
  const { handleAccessError } = useSession();
  const [result, setResult] = useState(loading);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!permitted) return;
    let active = true;
    let controller = null;
    queueMicrotask(() => {
      if (!active) return;
      controller = new AbortController();
      fetchRecords(controller.signal).then((records) => {
        if (active && !controller.signal.aborted) setResult({ status: 'ready', records });
      }).catch((error) => {
        if (!active || controller.signal.aborted) return;
        if (handleAccessError(error)) return;
        setResult(error.status === 403 ? denied : { status: 'error' });
      });
    });
    return () => {
      active = false;
      controller?.abort();
    };
  }, [attempt, fetchRecords, permitted, handleAccessError]);

  function reload() {
    setResult(loading);
    setAttempt((previous) => previous + 1);
  }

  return { ...(permitted ? result : denied), reload };
}
