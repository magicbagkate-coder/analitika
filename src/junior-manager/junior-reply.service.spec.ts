import { JuniorReplyService } from './junior-reply.service';

const REPLY = { text: 'Є 🌸', modelKey: '', photosArticle: '', photoNumbers: [], sendOrderForm: false, handoff: 'none' as const, handoffReason: '' };

function build(provider: 'gemini' | 'claude', gemini: jest.Mock) {
  const claude = { replyToClient: jest.fn().mockResolvedValue({ ...REPLY, text: 'від Claude' }) };
  const service = new JuniorReplyService({ getJuniorReplyProvider: () => provider } as never, claude as never, { replyToClient: gemini } as never, { replyToClient: jest.fn().mockResolvedValue({ ...REPLY, text: 'від DeepSeek' }) } as never);
  return { service, claude };
}

describe('JuniorReplyService', () => {
  it('lets Gemini write the reply when it is the chosen provider', async () => {
    const { service, claude } = build('gemini', jest.fn().mockResolvedValue(REPLY));

    expect((await service.replyToClient({} as never)).text).toBe('Є 🌸');
    expect(claude.replyToClient).not.toHaveBeenCalled();
  });

  it('lets Claude answer the same turn when Gemini fails', async () => {
    const { service } = build('gemini', jest.fn().mockRejectedValue(new Error('HTTP 429')));

    expect((await service.replyToClient({} as never)).text).toBe('від Claude');
  });

  it('never calls Gemini when Claude is the provider', async () => {
    const gemini = jest.fn();
    const { service } = build('claude', gemini);

    expect((await service.replyToClient({} as never)).text).toBe('від Claude');
    expect(gemini).not.toHaveBeenCalled();
  });
});

describe('JuniorReplyService with DeepSeek on Mistral', () => {
  it('lets the Mistral-hosted model write the reply when it is the chosen provider', async () => {
    const claude = { replyToClient: jest.fn() };
    const service = new JuniorReplyService({ getJuniorReplyProvider: () => 'mistral' } as never, claude as never, { replyToClient: jest.fn() } as never, { replyToClient: jest.fn().mockResolvedValue({ ...REPLY, text: 'від DeepSeek' }) } as never);

    expect((await service.replyToClient({} as never)).text).toBe('від DeepSeek');
    expect(claude.replyToClient).not.toHaveBeenCalled();
  });
});
