type HttpFailure = { response?: { status?: number }; code?: string };

/** Failures that happen before anything reaches the proxy, so nothing could have been sent on. */
const NOT_CONNECTED = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EHOSTUNREACH', 'ENETUNREACH', 'EAI_AGAIN']);

/**
 * The proxy's own refusals: 402 — its paid traffic ran out (2026-12-24: every request failed from midnight), 407 — a wrong
 * login. It says them before it connects to Sitniks, so nothing was sent on and even a message is safe to repeat.
 */
const PROXY_REFUSALS = new Set([402, 407]);

/**
 * A proxy that did not answer (no HTTP response at all) or refused is replaced by a straight request (2026-12-19). A read is
 * always safe to repeat; a POST (a message to a client) only when the proxy could not be reached at all — after a
 * timeout it may already be on its way, and a client must never get it twice.
 */
export function isProxyFailure(params: { error: unknown; method: string }): boolean {
  const failure = params.error as HttpFailure | null;
  if (!failure) return false;
  if (failure.response) return PROXY_REFUSALS.has(failure.response.status ?? 0);
  if (params.method !== 'POST') return true;
  return NOT_CONNECTED.has(failure.code ?? '');
}
