export const MCP_SERVER_NAME = 'magicbag-bas-readonly';
export const MCP_SERVER_VERSION = '1.0.0';
/** The protocol versions this server speaks (Streamable HTTP, stateless); the newest is offered when a client asks for an unknown one. */
export const MCP_PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26'];

export const BAS_REQUEST_TIMEOUT_MS = 90_000;
/** The full list is ~10 MB and ~25 s to read: kept this long, and read by one request at a time. */
export const FULL_LIST_CACHE_MS = 10 * 60 * 1000;

export const MAX_ARTICLE_LENGTH = 64;
export const BARCODE_PATTERN = /^\d{8,14}$/;
export const DEFAULT_PAGE_SIZE = 100;
export const MAX_PAGE_SIZE = 200;

/** Requests per minute per client address, and failed sign-ins tolerated per ten minutes before a lock-out. */
export const RATE_LIMIT_PER_MINUTE = 60;
export const MAX_FAILED_AUTH = 20;
export const FAILED_AUTH_WINDOW_MS = 10 * 60 * 1000;
