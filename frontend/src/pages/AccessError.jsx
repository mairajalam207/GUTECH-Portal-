import { useEffect, useRef } from 'react';
import StatusMessage from '../components/StatusMessage.jsx';

export default function AccessError({ title, children, action }) {
  const heading = useRef(null);
  useEffect(() => { heading.current.focus(); }, [title]);

  return (
    <section aria-labelledby="access-error-heading">
      <h1 id="access-error-heading" tabIndex={-1} ref={heading}>{title}</h1>
      <StatusMessage tone="error">{children}</StatusMessage>
      {action}
    </section>
  );
}
