import { JuniorManagerSenderService } from './junior-manager-sender.service';

type Dependencies = ConstructorParameters<typeof JuniorManagerSenderService>;

jest.mock('./junior-manager.constants', () => ({ ...jest.requireActual('./junior-manager.constants'), SEND_GAP_MS: 0 }));

describe('JuniorManagerSenderService', () => {
  const parts = [{ text: 'Показую' }, { text: 'Перша' }, { attachment: 'a1' }, { text: 'Друга' }, { attachment: 'a2' }];

  function createSender() {
    const sendMessage = jest.fn(async () => ({ outcome: 'sent' }));
    return { sendMessage, sender: new JuniorManagerSenderService({ sendMessage } as unknown as Dependencies[0], {} as Dependencies[1], {} as Dependencies[2]) };
  }

  it('stops before the next bag when she has written again, never between a bag and its photo (2026-12-30)', async () => {
    const { sender, sendMessage } = createSender();
    const wroteAgain = jest.fn().mockResolvedValueOnce(false).mockResolvedValue(true);

    await expect(sender.sendParts({ chatId: 'chat', parts, wroteAgain })).resolves.toBe(3);

    expect(sendMessage).toHaveBeenCalledTimes(3);
  });

  it('sends everything when she keeps silent', async () => {
    const { sender } = createSender();

    await expect(sender.sendParts({ chatId: 'chat', parts, wroteAgain: async () => false })).resolves.toBe(5);
    await expect(sender.sendParts({ chatId: 'chat', parts })).resolves.toBe(5);
  });
});
