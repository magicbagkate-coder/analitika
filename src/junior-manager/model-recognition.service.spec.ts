import { ModelRecognitionService } from './model-recognition.service';

const FOUND = { text: 'визначив', modelKey: 'M1103', sure: true };
const PARAMS = { question: 'q', transcript: 't', clientImages: [], lookup: jest.fn(), previews: jest.fn() };
const CANDIDATES = [{ type: 'text', text: 'Схожа за картинкою №1: модель M1103' }];

function build(provider: 'gemini' | 'claude', gemini: jest.Mock) {
  const claude = { identify: jest.fn().mockResolvedValue({ ...FOUND, modelKey: 'FROM-CLAUDE' }) };
  const service = new ModelRecognitionService({ getRecognitionProvider: () => provider } as never, claude as never, { identify: gemini } as never, { findCandidates: async () => CANDIDATES } as never, { confirm: async (params: { found: unknown }) => params.found } as never);
  return { service, claude };
}

describe('ModelRecognitionService', () => {
  it('uses Gemini when it is the chosen provider', async () => {
    const gemini = jest.fn().mockResolvedValue(FOUND);
    const { service, claude } = build('gemini', gemini);

    expect(await service.identify(PARAMS)).toEqual(FOUND);
    expect(gemini).toHaveBeenCalledWith({ ...PARAMS, pictureCandidates: CANDIDATES });
    expect(claude.identify).not.toHaveBeenCalled();
  });

  it('falls back to Claude when Gemini fails', async () => {
    const { service, claude } = build('gemini', jest.fn().mockRejectedValue(new Error('HTTP 503')));

    expect((await service.identify(PARAMS)).modelKey).toBe('FROM-CLAUDE');
    expect(claude.identify).toHaveBeenCalledTimes(1);
  });

  it('never calls Gemini when Claude is the provider', async () => {
    const gemini = jest.fn();
    const { service } = build('claude', gemini);

    expect((await service.identify(PARAMS)).modelKey).toBe('FROM-CLAUDE');
    expect(gemini).not.toHaveBeenCalled();
  });
});
