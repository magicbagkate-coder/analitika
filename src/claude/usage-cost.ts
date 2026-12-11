/** Dollars per million tokens (list prices assumed 2026-12-11; the real bill is in the Anthropic console). */
const RATES = { sonnet: { input: 3, output: 15 }, opus: { input: 5, output: 25 } };
const CACHE_WRITE_FACTOR = 1.25;
const CACHE_READ_FACTOR = 0.1;

export type UsageCounts = { input_tokens: number; output_tokens: number; cache_creation_input_tokens?: number | null; cache_read_input_tokens?: number | null };

/** What one model call cost, in dollars: the tally behind the «сколько стоит диалог» figures in the log. */
export function estimateCostUsd(params: { tier: keyof typeof RATES; usage: UsageCounts }): number {
  const { input, output } = RATES[params.tier];
  const { usage } = params;
  const inputTokens = usage.input_tokens + (usage.cache_creation_input_tokens ?? 0) * CACHE_WRITE_FACTOR + (usage.cache_read_input_tokens ?? 0) * CACHE_READ_FACTOR;
  return (inputTokens * input + usage.output_tokens * output) / 1_000_000;
}
