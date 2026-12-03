import { ClaudeTouchService } from './claude-touch.service';
import { plainMessage } from './touch-plain-messages';

const VIDEO_TEXT = 'Знайшла для Вас чудовий відеоогляд цієї моделі 🤍 Чи вдалося Вам визначитися з вибором?';

function build(answers: string[]) {
  const config = { getAnthropicApiKey: () => 'test-key', getAnthropicModel: () => 'test-model' };
  const service = new ClaudeTouchService(config as never);
  const writer = jest.fn();
  answers.forEach((text) => writer.mockResolvedValueOnce({ shouldTouch: true, skipReason: '', messageText: text, usedDetails: [] }));
  Object.assign(service, { askWriter: writer });
  return { service, writer };
}

describe('ClaudeTouchService without video', () => {
  it('never sends a text about a video when no video goes out', async () => {
    const { service, writer } = build([VIDEO_TEXT, VIDEO_TEXT]);
    const result = await service.writeTouchTexts({ clientName: 'client', messagesNewestFirst: [], videoCount: 0 });
    expect(writer).toHaveBeenCalledTimes(2);
    expect(result.messageText).toBe(plainMessage(0));
  });

  it('keeps the video opening when a video does go out', async () => {
    const { service, writer } = build([VIDEO_TEXT]);
    const result = await service.writeTouchTexts({ clientName: 'client', messagesNewestFirst: [], videoCount: 1 });
    expect(writer).toHaveBeenCalledTimes(1);
    expect(result.messageText).toBe(VIDEO_TEXT);
  });
});
