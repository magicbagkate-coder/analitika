export type OAuthClient = { clientId: string; redirectUris: string[]; name: string; createdAt: number };

/** A token is kept only as its SHA-256; the plain value exists in the answer to ChatGPT and nowhere else. */
export type StoredToken = { hash: string; kind: 'access' | 'refresh'; clientId: string; resource: string; expiresAt: number };

export type OAuthStoreFile = { clients: OAuthClient[]; tokens: StoredToken[] };

export type AuthCode = { clientId: string; redirectUri: string; challenge: string; resource: string; expiresAt: number };

export type IssuedTokens = { access_token: string; token_type: 'Bearer'; expires_in: number; refresh_token: string; scope: string };

/** The parameters of an authorization request, as checked before the login page is shown. */
export type AuthorizeRequest = { clientId: string; redirectUri: string; state: string; challenge: string; resource: string };
