import { buildTurnTask, parseJuniorReply } from './junior-reply-shared';

const BASE = { identification: '', knownModel: '', similarReplies: '', transcript: 'КЛІЄНТКА: [фото]', greetingSent: false };

describe('buildTurnTask', () => {
  it('puts her latest question on its own line so the reply answers it', () => {
    expect(buildTurnTask({ ...BASE, lastClientText: 'яка вона в середині?' })).toContain('ОСТАННЄ ПОВІДОМЛЕННЯ КЛІЄНТКИ — відповідай САМЕ на нього, на кожне її питання, і лише потім пропонуй далі: «яка вона в середині?»');
  });

  it('adds no such line when she sent only a photo', () => {
    expect(buildTurnTask(BASE)).not.toContain('ОСТАННЄ ПОВІДОМЛЕННЯ');
  });
});

describe('parseJuniorReply', () => {
  it('says «фермуар» for «поцілунчик» and «поцілунок» too (rehearsal, 2026-12-29)', () => {
    expect(parseJuniorReply({ text: 'Клатч із застібкою-поцілунком' }).text).toBe('Клатч із застібкою-фермуаром');
    expect(parseJuniorReply({ text: 'Застібка у вигляді поцілунчика' }).text).toBe('Застібка у вигляді фермуара');
  });

  it('turns the warehouse word «поцілуйчик» into «фермуар»', () => {
    const reply = parseJuniorReply({ text: 'Застібка-рамка «поцілуйчик» і ремінець 🤎', handoff: 'none' });

    expect(reply.text).toBe('Застібка-рамка фермуар і ремінець 🤎');
  });
});
