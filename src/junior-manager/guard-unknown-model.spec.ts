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
});
