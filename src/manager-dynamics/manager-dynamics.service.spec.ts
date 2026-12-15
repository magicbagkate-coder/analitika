import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ManagerDynamicsService } from './manager-dynamics.service';

jest.mock('./dynamics-recognizer', () => ({
  ...jest.requireActual('./dynamics-recognizer'),
  recognizeDynamics: jest.fn().mockResolvedValue({ period: 'грудень', title: 'Продажі', columns: ['Сума'], rows: [{ manager: 'Оля', values: ['120 000 грн'] }], doubts: '' }),
}));

describe('ManagerDynamicsService', () => {
  let dir: string;
  let photoHandler: (photo: { fileId: string; caption: string }) => Promise<string | null>;
  const sheet = { append: jest.fn().mockResolvedValue(undefined) };

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'dyn-'));
    sheet.append.mockClear();
    const ownerBot = { onPhoto: (handler: typeof photoHandler) => { photoHandler = handler; }, onDocument: jest.fn(), downloadFile: jest.fn().mockResolvedValue(Buffer.from('picture-bytes')) };
    const config = { getBotDataDir: () => dir, getGeminiApiKey: () => 'key', getGeminiRecognitionModel: () => 'gemini-4-hydrogen' };
    new ManagerDynamicsService(config as never, ownerBot as never, sheet as never).onModuleInit();
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('keeps the screenshot, writes the figures in long format and tells the owner what it wrote', async () => {
    const reply = await photoHandler({ fileId: 'f1', caption: '' });

    expect(reply).toContain('Внесла');
    expect(reply).toContain('Оля: Сума 120 000 грн');
    expect(sheet.append).toHaveBeenCalledWith([[expect.any(String), 'грудень', 'Продажі', 'Оля', 'Сума', '120 000 грн', '120000', expect.any(String)]]);
    expect(readdirSync(join(dir, 'manager-dynamics')).some((file) => file.endsWith('.jpg'))).toBe(true);
  });

  it('writes the same picture only once', async () => {
    await photoHandler({ fileId: 'f1', caption: '' });
    const second = await photoHandler({ fileId: 'f1', caption: '' });

    expect(second).toContain('уже внесён');
    expect(sheet.append).toHaveBeenCalledTimes(1);
  });
});
