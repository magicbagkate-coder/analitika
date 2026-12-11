import { estimateCostUsd } from './usage-cost';

describe('estimateCostUsd', () => {
  it('prices plain, cache-written and cache-read input and the output separately', () => {
    const usage = { input_tokens: 1_000_000, output_tokens: 1_000_000, cache_creation_input_tokens: 1_000_000, cache_read_input_tokens: 1_000_000 };
    // input 1M×3 + write 1M×3×1.25 + read 1M×3×0.1 + output 1M×15
    expect(estimateCostUsd({ tier: 'sonnet', usage })).toBeCloseTo(3 + 3.75 + 0.3 + 15, 5);
  });

  it('treats missing cache fields as zero', () => {
    expect(estimateCostUsd({ tier: 'opus', usage: { input_tokens: 2_000_000, output_tokens: 0 } })).toBeCloseTo(10, 5);
  });
});
