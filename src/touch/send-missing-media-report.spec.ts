import { sendMissingMediaReport } from './send-missing-media-report';
import { emptyMissingMedia } from './touch-missing';

function build() {
  const telegramService = { sendOwnerMessage: jest.fn().mockResolvedValue(undefined) };
  const ownerBot = { sendWithButtons: jest.fn().mockResolvedValue(1) };
  return { telegramService, ownerBot, send: (missing: ReturnType<typeof emptyMissingMedia>) => sendMissingMediaReport({ missing, telegramService: telegramService as never, ownerBot: ownerBot as never }) };
}

describe('sendMissingMediaReport', () => {
  it('puts "added the article / the video", "touch without video" and "touch anyway" buttons under their clients, one row each', async () => {
    const { ownerBot, send } = build();
    const missing = emptyMissingMedia();
    missing.noArticle.push({ chatId: '10', clientName: 'ann' });
    missing.noVideo.push({ chatId: '20', clientName: 'olga', article: 'M1' }, { chatId: '20', clientName: 'olga', article: 'M2' });
    missing.skipped.push({ chatId: '30', clientName: 'kate', reason: 'r', attemptId: 'a30' });
    await send(missing);

    const rows = ownerBot.sendWithButtons.mock.calls[0][0].rows;
    expect(rows).toEqual([
      [{ label: 'Добавила артикул: ann', data: 'retry:10' }],
      [{ label: 'Касание без видео: ann', data: 'textonly:10' }],
      [{ label: 'Добавила видео: olga', data: 'retry:20' }],
      [{ label: 'Касание без видео: olga', data: 'textonly:20' }],
      [{ label: 'Всё равно коснуться: kate', data: 'force:a30' }],
    ]);
  });

  it('sends plain text when there is no client to name', async () => {
    const { telegramService, ownerBot, send } = build();
    await send(emptyMissingMedia());
    expect(ownerBot.sendWithButtons).not.toHaveBeenCalled();
    expect(telegramService.sendOwnerMessage).toHaveBeenCalled();
  });
});
