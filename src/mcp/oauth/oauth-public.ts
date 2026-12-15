import { OAUTH_SCOPE } from './oauth.constants';

/** The public addresses everything is announced under (MCP_PUBLIC_BASE_URL, e.g. https://trendmagic.duckdns.org). */
export type PublicUrls = { issuer: string; resource: string; resourceMetadata: string };

export function publicUrls(baseUrl: string): PublicUrls {
  const issuer = baseUrl.replace(/\/+$/, '');
  return { issuer, resource: `${issuer}/mcp`, resourceMetadata: `${issuer}/.well-known/oauth-protected-resource` };
}

/** RFC 9728: where ChatGPT learns which authorization server guards /mcp. */
export function protectedResourceMetadata(urls: PublicUrls): object {
  return { resource: urls.resource, authorization_servers: [urls.issuer], scopes_supported: [OAUTH_SCOPE], bearer_methods_supported: ['header'], resource_name: 'MagicBag BAS (read-only)' };
}

/** RFC 8414, with RFC 9207 iss in every authorization response so ChatGPT can use its stable callback. */
export function authorizationServerMetadata(urls: PublicUrls): object {
  return {
    issuer: urls.issuer,
    authorization_endpoint: `${urls.issuer}/oauth/authorize`,
    token_endpoint: `${urls.issuer}/oauth/token`,
    registration_endpoint: `${urls.issuer}/oauth/register`,
    scopes_supported: [OAUTH_SCOPE],
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    authorization_response_iss_parameter_supported: true,
  };
}

/** The 401 challenge that points ChatGPT at the metadata (MCP authorization spec). */
export const bearerChallenge = (urls: PublicUrls): string => `Bearer resource_metadata="${urls.resourceMetadata}", scope="${OAUTH_SCOPE}"`;
