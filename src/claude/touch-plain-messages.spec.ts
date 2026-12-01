import { plainMessage } from './touch-plain-messages';

describe('plainMessage', () => {
  it('never speaks of a video when none goes out', () => {
    expect(plainMessage(0)).not.toMatch(/відео/i);
  });

  it('talks about variants for several videos and about one model for one', () => {
    expect(plainMessage(3)).toContain('кілька чудових варіантів');
    expect(plainMessage(1)).toContain('цієї моделі');
  });
});
