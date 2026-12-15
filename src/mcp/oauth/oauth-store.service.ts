import { Injectable, Logger } from '@nestjs/common';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import type { AuthCode, IssuedTokens, OAuthClient, OAuthStoreFile, StoredToken } from './oauth.types';

import { ACCESS_TOKEN_TTL_MS, AUTH_CODE_TTL_MS, MAX_CLIENTS, OAUTH_SCOPE, REFRESH_TOKEN_TTL_MS, STORE_FILE } from './oauth.constants';
import { randomToken, sha256 } from './oauth-crypto';

/**
 * Registered ChatGPT clients and issued tokens, in a file on the bot-data volume so a restart logs nobody out. Tokens are
 * stored hashed; authorization codes live in memory for ten minutes and are used once.
 */
@Injectable()
export class OAuthStoreService {
  private readonly logger = new Logger(OAuthStoreService.name);
  private readonly codes = new Map<string, AuthCode>();
  private data: OAuthStoreFile | null = null;
  private file = STORE_FILE;
  private now: () => number = Date.now;

  /** Tests point the store at a temporary file and a fixed clock. */
  useForTest(params: { file: string; now: () => number }): void {
    this.file = params.file;
    this.now = params.now;
    this.data = null;
  }

  registerClient(params: { redirectUris: string[]; name: string }): OAuthClient | null {
    const data = this.load();
    if (data.clients.length >= MAX_CLIENTS) return null;
    const client: OAuthClient = { clientId: randomToken(), redirectUris: params.redirectUris, name: params.name.slice(0, 100), createdAt: this.now() };
    data.clients.push(client);
    this.save();
    return client;
  }

  findClient(clientId: string): OAuthClient | null {
    return this.load().clients.find((client) => client.clientId === clientId) ?? null;
  }

  issueCode(params: Omit<AuthCode, 'expiresAt'>): string {
    const code = randomToken();
    this.codes.set(sha256(code), { ...params, expiresAt: this.now() + AUTH_CODE_TTL_MS });
    return code;
  }

  /** The code's request, once: a second use finds nothing. */
  takeCode(code: string): AuthCode | null {
    const key = sha256(code);
    const found = this.codes.get(key);
    this.codes.delete(key);
    return found && found.expiresAt > this.now() ? found : null;
  }

  issueTokens(params: { clientId: string; resource: string }): IssuedTokens {
    const access = randomToken();
    const refresh = randomToken();
    const data = this.load();
    data.tokens = data.tokens.filter((token) => token.expiresAt > this.now());
    data.tokens.push(this.stored({ value: access, kind: 'access', ttl: ACCESS_TOKEN_TTL_MS, ...params }), this.stored({ value: refresh, kind: 'refresh', ttl: REFRESH_TOKEN_TTL_MS, ...params }));
    this.save();
    return { access_token: access, token_type: 'Bearer', expires_in: Math.floor(ACCESS_TOKEN_TTL_MS / 1000), refresh_token: refresh, scope: OAUTH_SCOPE };
  }

  /** Refresh-token rotation: the old refresh token is spent, a new pair is issued. */
  refresh(params: { refreshToken: string; clientId: string }): IssuedTokens | null {
    const data = this.load();
    const found = data.tokens.find((token) => token.kind === 'refresh' && token.hash === sha256(params.refreshToken));
    if (!found || found.clientId !== params.clientId || found.expiresAt <= this.now()) return null;
    data.tokens = data.tokens.filter((token) => token !== found);
    return this.issueTokens({ clientId: found.clientId, resource: found.resource });
  }

  /** A live access token for this resource. */
  verifyAccess(params: { token: string; resource: string }): boolean {
    const hash = sha256(params.token);
    return this.load().tokens.some((token) => token.kind === 'access' && token.hash === hash && token.resource === params.resource && token.expiresAt > this.now());
  }

  private stored(params: { value: string; kind: StoredToken['kind']; ttl: number; clientId: string; resource: string }): StoredToken {
    return { hash: sha256(params.value), kind: params.kind, clientId: params.clientId, resource: params.resource, expiresAt: this.now() + params.ttl };
  }

  private load(): OAuthStoreFile {
    if (this.data) return this.data;
    try {
      this.data = existsSync(this.file) ? (JSON.parse(readFileSync(this.file, 'utf8')) as OAuthStoreFile) : { clients: [], tokens: [] };
    } catch (error) {
      this.logger.error(`OAuth store unreadable, starting empty: ${(error as Error).message}`);
      this.data = { clients: [], tokens: [] };
    }
    return this.data;
  }

  private save(): void {
    mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 });
    const temporary = `${this.file}.tmp`;
    writeFileSync(temporary, JSON.stringify(this.data), { mode: 0o600 });
    renameSync(temporary, this.file);
  }
}
