import { guardUnknownModel } from './guard-unknown-model';

const REPLY = { text: 'Надсилаю фото 🌸', modelKey: 'Q6185', photosArticle: 'Q6185', photoNumbers: [1, 3], sendOrderForm: false, handoff: 'none' as const, handoffReason: '' };

describe('guardUnknownModel', () => {
  it('drops photos and the model of a bag nobody identified', () => {
    const result = guardUnknownModel({ reply: REPLY, modelKnown: false, clientText: 'продублюйте фото рюкзака і вартість' });

    expect(result.stripped).toBe(true);
    expect(result.reply).toEqual({ ...REPLY, modelKey: '', photosArticle: '', photoNumbers: [] });
  });

  it('keeps them when the chat already has a known or recognised model', () => {
    expect(guardUnknownModel({ reply: REPLY, modelKnown: true, clientText: 'фото' })).toEqual({ reply: REPLY, stripped: false });
  });

  it('keeps them when the client wrote the article herself, even in Cyrillic look-alikes', () => {
    const result = guardUnknownModel({ reply: REPLY, modelKnown: false, clientText: 'Є фото моделі Q 6185?' });

    expect(result).toEqual({ reply: REPLY, stripped: false });
  });

  it('leaves a reply without photos or a model untouched', () => {
    const plain = { ...REPLY, modelKey: '', photosArticle: '', photoNumbers: [] };

    expect(guardUnknownModel({ reply: plain, modelKnown: false, clientText: 'привіт' })).toEqual({ reply: plain, stripped: false });
  });

  it('lets suggestions through when she asks what there is (owner, 2026-12-28: the photos were cut)', () => {
    const offers = [{ text: 'Шопер — 3600 грн', article: 'C1157H', colour: 'BLACK' }];
    const reply = { ...REPLY, modelKey: '', photosArticle: '', photoNumbers: [], offers };

    expect(guardUnknownModel({ reply, modelKnown: false, clientText: 'Які є чорні сумки під А4?' }).reply.offers).toEqual(offers);
  });

  it('asks which bag she means instead of suggesting a random one', () => {
    const reply = { ...REPLY, offers: [{ text: 'Рюкзак — 1500 грн', article: '9001', colour: 'BLACK' }] };
    const result = guardUnknownModel({ reply, modelKnown: false, clientText: 'продублюйте фото рюкзака і вартість' });

    expect(result.reply.offers).toEqual([]);
    expect(result.reply.text).toContain('назву або ціну з допису');
  });

  it('keeps the photos of a bag that was already suggested in this chat', () => {
    expect(guardUnknownModel({ reply: REPLY, modelKnown: false, clientText: 'а фото є?', offeredKeys: ['Q6185'] })).toEqual({ reply: REPLY, stripped: false });
  });
});
