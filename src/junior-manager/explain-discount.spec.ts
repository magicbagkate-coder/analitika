import type { JuniorReply } from '../claude/junior-reply-shared';

import { explainDiscount } from './explain-discount';

const REPLY: JuniorReply = { text: 'Є ще варіанти', offers: [], modelKey: '', photosArticle: '', photoNumbers: [], sendOrderForm: false, handoff: 'none', handoffReason: '' };
const explain = (lastClientText: string, shopTexts: string[]): string => explainDiscount({ reply: REPLY, lastClientText, shopTexts, hasOffered: true }).text;

describe('explainDiscount', () => {
  it('says the bags on sale are new when she asks for ones without flaws (2026-12-30)', () => {
    expect(explain('Оса без уцінок немає?', ['Вартість зі знижкою — 2360 грн замість 2950 грн'])).toContain('нові сумочки, без дефектів');
  });

  it('leaves the answer when a marked-down bag was shown or she asks about something else', () => {
    expect(explain('а без уцінок немає?', ['Вартість зі знижкою — 2360 грн', 'Ця сумочка з уцінкою, 1900 грн'])).toBe(REPLY.text);
    expect(explain('а чорна є?', ['Вартість зі знижкою — 2360 грн'])).toBe(REPLY.text);
  });
});
