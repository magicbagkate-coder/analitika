import type { GeminiUsage } from './gemini.types';

/** $ per million tokens, paid tier, at the prices from 2027-01-01 (Gemini pricing page read 2026-12-14). Thinking bills as output. */
const RATES = new Map([
  ['gemini-4-hydrogen', { input: 1.5, cached: 0.075, output: 7.5 }],
  ['gemini-3.8-flash', { input: 1.5, cached: 0.15, output: 7.5 }],
  ['gemini-3.1-pro-preview', { input: 2, cached: 0.2, output: 12 }],
  ['gemini-3.5-flash-lite', { input: 0.3, cached: 0.03, output: 2.5 }],
]);
const FALLBACK_RATES = { input: 1.5, cached: 0.075, output: 7.5 };

/** What one Gemini call cost, in dollars: the tally behind the «Identifier cost» line in the log. */
export function estimateGeminiCostUsd(params: { model: string; usage: GeminiUsage }): number {
  const rates = RATES.get(params.model) ?? FALLBACK_RATES;
  const { usage } = params;
  const cached = usage.cachedContentTokenCount ?? 0;
  const freshInput = (usage.promptTokenCount ?? 0) - cached;
  const output = (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0);
  return (freshInput * rates.input + cached * rates.cached + output * rates.output) / 1_000_000;
}
