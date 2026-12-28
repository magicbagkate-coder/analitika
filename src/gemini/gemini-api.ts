import type { GeminiRequest, GeminiResponse } from './gemini.types';

import { fetchWithRateLimit } from '../ai-limits/fetch-with-rate-limit';

const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
/** A recognition step took ~20 s in the test (2026-12-14); 90 s is the same bound every Claude call has. */
const REQUEST_TIMEOUT_MS = 90_000;

/** One generateContent call; throws with the HTTP status on any non-2xx answer so the caller can fall back. */
export async function callGemini(params: { apiKey: string; model: string; request: GeminiRequest }): Promise<GeminiResponse> {
  const response = await fetchWithRateLimit(() => fetch(`${GEMINI_URL}/${params.model}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': params.apiKey },
    body: JSON.stringify(params.request),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  }));
  const body = (await response.json()) as GeminiResponse;
  if (!response.ok) throw new Error(`Gemini ${params.model} HTTP ${response.status}: ${JSON.stringify(body).slice(0, 300)}`);
  return body;
}
