export async function portalRequest(path, options) {
  const response = await fetch(path, {
    cache: 'no-store',
    credentials: 'same-origin',
    ...options,
    signal: options?.signal
      ? AbortSignal.any([options.signal, AbortSignal.timeout(15_000)])
      : AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const error = new Error('Portal request failed.');
    error.status = response.status;
    error.code = body?.error?.code;
    throw error;
  }
  return response.status === 204 ? undefined : response.json();
}
