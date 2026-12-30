import type { JuniorReply } from '../claude/junior-reply-shared';

import { askWhatIsWrong } from './ask-what-is-wrong';

const REPLY: JuniorReply = { text: 'Показую ще', offers: [{ text: 'Шоколадна сумочка', article: 'A1', colour: '' }], modelKey: '', photosArticle: '', photoNumbers: [], sendOrderForm: false, handoff: 'none', handoffReason: '' };
const ask = (lastClientText: string, params: { shopTexts?: string[]; hasOffered?: boolean } = {}): JuniorReply => askWhatIsWrong({ reply: REPLY, lastClientText, shopTexts: params.shopTexts ?? [], hasOffered: params.hasOffered ?? true });

describe('askWhatIsWrong', () => {
  it('asks what to change instead of three more bags (2026-12-30)', () => {
    ['Нууу не знаю щось не дуже', 'не подобається', 'не то', 'что-то не очень'].forEach((text) => {
      expect(ask(text).offers).toEqual([]);
      expect(ask(text).text).toContain('що хотілося б інакше');
    });
  });

  it('asks once: the next time she is shown other bags', () => {
    expect(ask('не дуже', { shopTexts: [ask('не дуже').text] })).toBe(REPLY);
  });

  it('answers when she has said what is wrong or asked for something', () => {
    ['ціна не дуже', 'не дуже, а чорна є?', 'не подобається форма', 'не знаю, подумаю', 'не дуже велику', 'не дуже, хочу бордову', 'не тепер'].forEach((text) => expect(ask(text)).toBe(REPLY));
  });

  it('keeps quiet before any bag was shown', () => {
    expect(ask('не знаю', { hasOffered: false })).toBe(REPLY);
  });
});
