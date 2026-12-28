import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

/** Bags that look almost the same (twin_notes.js finds them by their photos), the closest first; note: how to tell them apart. */
const TWINS_FILE = 'model_twins.json';

export type ModelTwin = { twin: string; note: string };
export type ModelTwins = { [modelKey: string]: ModelTwin[] };

export function readModelTwins(botDataDir: string): ModelTwins {
  const path = join(botDataDir, 'stock', TWINS_FILE);
  return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as ModelTwins) : {};
}
