import type { Request } from 'express';

/** Loopback and docker/private networks: a request from there came through our own HTTPS proxy. */
const PRIVATE_ADDRESS = /^(::ffff:)?(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|^::1$/;

/**
 * Behind the HTTPS proxy every request comes from the proxy's address: limits and lock-outs counted on it would let one
 * attacker lock out every client. From a private address the client is the first X-Forwarded-For entry instead.
 */
export function clientAddress(request: Request): string {
  const socket = request.socket.remoteAddress ?? 'unknown';
  const forwarded = request.headers['x-forwarded-for'];
  const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim();
  return PRIVATE_ADDRESS.test(socket) && first ? first : socket;
}
