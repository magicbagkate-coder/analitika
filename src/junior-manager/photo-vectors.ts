import type { Product } from './shop-data.types';

const INT8_MAX = 127;
const ARRIVAL_PREFIX = 'arrival:';

/** One of our photos: a catalogue photo (Drive id) or an arrival photo (file name). */
export type PhotoMatch = { product: Product; photoId: string; arrivalFile: string; score: number };
type VectorLine = { id: string; v: string };

export const arrivalVectorId = (file: string): string => `${ARRIVAL_PREFIX}${file}`;

/** Unit length, one byte per number: thousands of photos take a few megabytes and are compared in milliseconds. */
export function packVector(values: number[]): Int8Array {
  const length = Math.hypot(...values) || 1;
  const largest = Math.max(...values.map(Math.abs)) / length || 1;
  return Int8Array.from(values, (value) => Math.round((value / length / largest) * INT8_MAX));
}

export const vectorLine = (id: string, vector: Int8Array): string => JSON.stringify({ id, v: Buffer.from(vector).toString('base64') });

/** photo_vectors.jsonl: one photo per line; a broken last line (a build cut short) is skipped. */
export function parseVectors(text: string): Map<string, Int8Array> {
  const vectors = new Map<string, Int8Array>();
  text.split('\n').filter((line) => line.endsWith('}')).forEach((line) => {
    const row = JSON.parse(line) as VectorLine;
    vectors.set(row.id, new Int8Array(Buffer.from(row.v, 'base64')));
  });
  return vectors;
}

function similarity(left: Int8Array, right: Int8Array): number {
  let dot = 0;
  let leftSquare = 0;
  let rightSquare = 0;
  for (let index = 0; index < left.length; index += 1) {
    dot += left[index] * right[index];
    leftSquare += left[index] * left[index];
    rightSquare += right[index] * right[index];
  }
  return dot / (Math.sqrt(leftSquare * rightSquare) || 1);
}

function bestPhoto(params: { product: Product; ids: string[]; clientVectors: Int8Array[]; vectors: Map<string, Int8Array> }): PhotoMatch[] {
  const scored = params.ids.flatMap((id) => {
    const vector = params.vectors.get(id);
    return vector ? [{ id, score: Math.max(...params.clientVectors.map((client) => similarity(client, vector))) }] : [];
  });
  if (scored.length === 0) return [];
  const best = scored.reduce((top, item) => (item.score > top.score ? item : top));
  const isArrival = best.id.startsWith(ARRIVAL_PREFIX);
  return [{ product: params.product, score: best.score, photoId: isArrival ? '' : best.id, arrivalFile: isArrival ? best.id.slice(ARRIVAL_PREFIX.length) : '' }];
}

const byScore = (left: PhotoMatch, right: PhotoMatch): number => right.score - left.score;

/**
 * The models in stock whose photo looks most like the client's picture. Arrival photos (a white table, a label) are less like a
 * reel than studio ones, so they have places of their own: otherwise a bag that has only an arrival photo would never be shown.
 */
export function findLookalikes(params: { clientVectors: Int8Array[]; vectors: Map<string, Int8Array>; products: Product[]; catalogueLimit: number; arrivalLimit: number }): PhotoMatch[] {
  const { clientVectors, vectors, catalogueLimit, arrivalLimit } = params;
  const inStock = params.products.filter((product) => product.colours.length > 0);
  if (clientVectors.length === 0) return [];
  const catalogue = inStock.flatMap((product) => bestPhoto({ product, ids: product.photoIds, clientVectors, vectors })).sort(byScore).slice(0, catalogueLimit);
  const shown = new Set(catalogue.map((match) => match.product.key));
  const arrivals = inStock.filter((product) => !shown.has(product.key)).flatMap((product) => bestPhoto({ product, ids: (product.recognitionFiles ?? []).map(arrivalVectorId), clientVectors, vectors }));
  return [...catalogue, ...arrivals.sort(byScore).slice(0, arrivalLimit)];
}
