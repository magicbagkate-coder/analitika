type HttpFailure = { response?: unknown; code?: string };

/** Failures that happen before anything reaches the proxy, so nothing could have been sent on. */
const NOT_CONNECTED = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EHOSTUNREACH', 'ENETUNREACH', 'EAI_AGAIN']);

/**
 * A proxy that did not answer (no HTTP response at all) is replaced by a straight request (2026-12-19). A read is
 * always safe to repeat; a POST (a message to a client) only when the proxy could not be reached at all — after a
 * timeout it may already be on its way, and a client must never get it twice.
 */
export function isProxyFailure(params: { error: unknown; method: string }): boolean {
  const failure = params.error as HttpFailure | null;
  if (!failure || failure.response) return false;
  if (params.method !== 'POST') return true;
  return NOT_CONNECTED.has(failure.code ?? '');
}
