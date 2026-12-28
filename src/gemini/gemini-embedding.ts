import { fetchWithRateLimit } from '../ai-limits/fetch-with-rate-limit';

const EMBEDDING_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-2:embedContent';
/** Vectors of different sizes or models cannot be compared: changing this means building photo_vectors.jsonl again. */
const VECTOR_SIZE = 768;
const REQUEST_TIMEOUT_MS = 15_000;

type EmbeddingResponse = { embedding?: { values?: number[] } };

/** What a picture shows, as numbers: pictures of the same bag get close vectors, whatever words describe it. */
export async function embedImage(params: { apiKey: string; mediaType: string; data: string }): Promise<number[]> {
  const response = await fetchWithRateLimit(() => fetch(EMBEDDING_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': params.apiKey },
    body: JSON.stringify({ content: { parts: [{ inline_data: { mime_type: params.mediaType, data: params.data } }] }, outputDimensionality: VECTOR_SIZE }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  }));
  const body = (await response.json()) as EmbeddingResponse;
  const values = body.embedding?.values;
  if (!response.ok || !Array.isArray(values) || values.length !== VECTOR_SIZE) throw new Error(`Gemini embedding HTTP ${response.status}: ${JSON.stringify(body).slice(0, 200)}`);
  return values;
}
