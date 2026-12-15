import { Body, Controller, Get, Logger, Post, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';

import type { AuthorizeRequest } from './oauth.types';

import { AppConfigService } from '../../config/app-config.service';
import { AccessLimiter } from '../mcp-access';
import { clientAddress } from '../client-address';
import { renderAuthorizePage, renderMessagePage } from './authorize-page';
import { passwordMatches, pkceMatches } from './oauth-crypto';
import { authorizationServerMetadata, protectedResourceMetadata, publicUrls } from './oauth-public';
import { OAuthStoreService } from './oauth-store.service';
import { describeRefused, isAllowedRedirect, matchesRegistered } from './redirect-uri';
import { OAUTH_TEXTS } from './oauth.texts';

type Fields = { [key: string]: unknown };
const text = (fields: Fields, name: string): string => (typeof fields[name] === 'string' ? (fields[name] as string) : '');

/**
 * OAuth 2.1 for ChatGPT's custom connectors (owner, 2026-12-15: «к обычному ChatGPT, на телефоне и компьютере»):
 * metadata, dynamic client registration, authorization code with PKCE S256 behind the owner's password, token and refresh.
 * Everything it grants is the read-only MCP scope.
 */
@Controller()
export class OAuthController {
  private readonly logger = new Logger(OAuthController.name);
  private readonly limiter = new AccessLimiter();

  constructor(
    private readonly appConfig: AppConfigService,
    private readonly store: OAuthStoreService,
  ) {}

  @Get(['.well-known/oauth-protected-resource', '.well-known/oauth-protected-resource/mcp'])
  resourceMetadata(): object {
    return protectedResourceMetadata(this.urls());
  }

  @Get(['.well-known/oauth-authorization-server', '.well-known/oauth-authorization-server/mcp'])
  serverMetadata(): object {
    return authorizationServerMetadata(this.urls());
  }

  @Post('oauth/register')
  register(@Req() request: Request, @Body() body: Fields, @Res() response: Response): void {
    if (!this.limiter.allow(clientAddress(request))) return void response.status(429).json({ error: 'too_many_requests' });
    const uris = Array.isArray(body?.redirect_uris) ? body.redirect_uris.filter((uri): uri is string => typeof uri === 'string') : [];
    const refused = uris.filter((uri) => !isAllowedRedirect(uri));
    if (uris.length === 0 || refused.length > 0) {
      this.logger.warn(`OAuth registration refused: redirect_uris ${JSON.stringify((uris.length ? refused : ['<none>']).map(describeRefused))}`);
      return void response.status(400).json({ error: 'invalid_redirect_uri', error_description: 'only ChatGPT callbacks and loopback addresses are accepted' });
    }
    const client = this.store.registerClient({ redirectUris: uris, name: text(body, 'client_name') || 'ChatGPT' });
    if (!client) return void response.status(400).json({ error: 'invalid_client_metadata', error_description: 'client limit reached' });
    this.logger.log(`OAuth client registered for ${uris.join(', ')}`);
    response.status(201).json({ client_id: client.clientId, client_id_issued_at: Math.floor(client.createdAt / 1000), client_name: client.name, redirect_uris: uris, grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' });
  }

  @Get('oauth/authorize')
  showLogin(@Query() query: Fields, @Res() response: Response): void {
    const checked = this.checkRequest(query);
    if (!checked) return void response.status(400).type('html').send(renderMessagePage(OAUTH_TEXTS.badRequest));
    response.type('html').set('Cache-Control', 'no-store').send(renderAuthorizePage({ request: checked }));
  }

  @Post('oauth/authorize')
  decide(@Req() request: Request, @Body() body: Fields, @Res() response: Response): void {
    const checked = this.checkRequest(body);
    if (!checked) return void response.status(400).type('html').send(renderMessagePage(OAUTH_TEXTS.badRequest));
    const back = new URL(checked.redirectUri);
    back.searchParams.set('state', checked.state);
    back.searchParams.set('iss', this.urls().issuer);
    if (text(body, 'decision') !== 'allow') {
      back.searchParams.set('error', 'access_denied');
      return void response.redirect(302, back.toString());
    }
    const address = clientAddress(request);
    const stored = this.appConfig.getMcpOAuthPasswordHash();
    if (!stored) return void response.status(503).type('html').send(renderMessagePage(OAUTH_TEXTS.closed));
    if (!this.limiter.allow(address)) return void response.status(429).type('html').send(renderMessagePage(OAUTH_TEXTS.tooMany));
    if (!passwordMatches({ password: text(body, 'password'), stored })) {
      this.limiter.recordFailure(address);
      this.logger.warn(`OAuth login refused from ${address}: wrong password`);
      return void response.status(401).type('html').send(renderAuthorizePage({ request: checked, message: OAUTH_TEXTS.wrongPassword }));
    }
    back.searchParams.set('code', this.store.issueCode({ clientId: checked.clientId, redirectUri: checked.redirectUri, challenge: checked.challenge, resource: checked.resource }));
    this.logger.log(`OAuth access granted to client ${checked.clientId.slice(0, 6)}…`);
    response.redirect(302, back.toString());
  }

  @Post('oauth/token')
  token(@Body() body: Fields, @Res() response: Response): void {
    response.set('Cache-Control', 'no-store');
    const grant = text(body, 'grant_type');
    const clientId = text(body, 'client_id');
    if (!this.store.findClient(clientId)) return void response.status(401).json({ error: 'invalid_client' });
    if (grant === 'refresh_token') {
      const tokens = this.store.refresh({ refreshToken: text(body, 'refresh_token'), clientId });
      return void (tokens ? response.json(tokens) : response.status(400).json({ error: 'invalid_grant' }));
    }
    if (grant !== 'authorization_code') return void response.status(400).json({ error: 'unsupported_grant_type' });
    const code = this.store.takeCode(text(body, 'code'));
    const valid = code && code.clientId === clientId && code.redirectUri === text(body, 'redirect_uri') && pkceMatches({ verifier: text(body, 'code_verifier'), challenge: code.challenge });
    if (!code || !valid) return void response.status(400).json({ error: 'invalid_grant' });
    response.json(this.store.issueTokens({ clientId, resource: code.resource }));
  }

  /** A request only goes on with a registered client, its own ChatGPT callback, PKCE S256, and our resource (or none). */
  private checkRequest(fields: Fields): AuthorizeRequest | null {
    const client = this.store.findClient(text(fields, 'client_id'));
    const redirectUri = text(fields, 'redirect_uri');
    const challenge = text(fields, 'code_challenge');
    const resource = text(fields, 'resource') || this.urls().resource;
    const method = text(fields, 'code_challenge_method') || 'S256';
    const typeOk = text(fields, 'response_type') === 'code' || fields.response_type === undefined;
    if (!client || !matchesRegistered({ requested: redirectUri, registered: client.redirectUris }) || !/^[A-Za-z0-9_-]{43}$/.test(challenge) || method !== 'S256' || !typeOk) return null;
    if (resource.replace(/\/+$/, '') !== this.urls().resource && resource.replace(/\/+$/, '') !== this.urls().issuer) return null;
    return { clientId: client.clientId, redirectUri, state: text(fields, 'state'), challenge, resource: this.urls().resource };
  }

  private urls() {
    return publicUrls(this.appConfig.getMcpPublicBaseUrl());
  }
}
