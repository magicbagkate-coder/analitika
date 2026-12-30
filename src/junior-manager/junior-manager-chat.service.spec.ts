import type { ChatListItem } from '../sitniks-chat-list/sitniks-chat-list.types';
import type { OutgoingPart } from './junior-manager-sender.service';

import { GREETING_TEXT, NEEDS_MANAGER_TAG, ORDER_TAG } from './junior-manager.constants';
import { JuniorManagerChatService } from './junior-manager-chat.service';

type Dependencies = ConstructorParameters<typeof JuniorManagerChatService>;

const ANSWER = { text: 'Який колір Вам до душі? 🌸', offers: [], question: '', modelKey: '', photosArticle: '', photoNumbers: [], sendOrderForm: false, handoff: 'none', handoffReason: '' };
const ago = (seconds: number): string => new Date(Date.now() - seconds * 1000).toISOString();
const message = (params: { id: string; seconds: number; text: string; fromShop?: boolean }) => ({ id: params.id, createdAt: ago(params.seconds), messageType: 'text', text: params.text, sentBy: params.fromShop ? 'shop' : '7' });

function createService(messages: unknown[]) {
  const sent: OutgoingPart[] = [];
  const config = { getJuniorResetTagsOnNewConversation: () => true, getJuniorGreetingFreshMinutes: (minutes: number) => minutes, getJuniorManagerMode: () => 'live', getJuniorVideoCard: () => ({ mode: 'off', link: '' }) };
  const sender = {
    sendParts: jest.fn(async (params: { parts: OutgoingPart[] }) => sent.push(...params.parts)),
    addTag: jest.fn(async () => undefined),
    notifyOwner: jest.fn(async () => undefined),
    removeTags: jest.fn(async (params: { chat: ChatListItem; tags: string[] }) => ({ ...params.chat, tags: params.chat.tags.filter((tag) => !params.tags.includes(tag)) })),
  };
  const knowledge = { getData: () => ({ golden: [], exchanges: [], playbooks: [], products: [] }), findProduct: () => null };
  const planner = { reset: jest.fn(), describeModel: () => '', describeOffered: () => '', offeredKeys: () => [], pickShown: () => '', forgetUnsent: jest.fn(), plan: (params: { reply: typeof ANSWER }) => ({ reply: params.reply, parts: [{ text: params.reply.text }] }) };
  const parts = [config, { listMessages: async () => ({ data: messages }) }, knowledge, { replyToClient: async () => ANSWER }, {}, planner, { download: async () => [] }, sender, {}, {}];
  return { service: new JuniorManagerChatService(...(parts as unknown as Dependencies)), sender, planner, sent };
}

const chatWith = (tags: string[]): ChatListItem => ({ id: 'chat', userId: 7, userName: 'Клієнтка', tags }) as unknown as ChatListItem;

describe('JuniorManagerChatService', () => {
  const lastAnswer = message({ id: 'm1', seconds: 900, text: 'Звісно, надсилаю фото 🌸', fromShop: true });

  it('takes the handover tag off together with the early greeting, or she would stay silent afterwards', async () => {
    const { service, sender, planner, sent } = createService([message({ id: 'm2', seconds: 5, text: 'Вітаю, що є в шоколаді?' }), lastAnswer]);

    await expect(service.handleChat(chatWith(['НБ', NEEDS_MANAGER_TAG]))).resolves.toBeGreaterThan(0);

    expect(sender.removeTags).toHaveBeenCalledTimes(1);
    expect(planner.reset).toHaveBeenCalledWith('chat');
    expect(sent).toEqual([{ text: GREETING_TEXT }]);
  });

  it('answers her question on the next look, without a second greeting', async () => {
    const { service, sent } = createService([message({ id: 'm3', seconds: 30, text: GREETING_TEXT, fromShop: true }), message({ id: 'm2', seconds: 40, text: 'Вітаю, що у Вас є?' }), lastAnswer]);

    await expect(service.handleChat(chatWith(['НБ']))).resolves.toBeNull();

    expect(sent).toEqual([{ text: ANSWER.text }]);
  });

  it('goes on answering after she called a manager: one more question must not meet silence', async () => {
    const { service, sent } = createService([message({ id: 'm2', seconds: 40, text: 'а така є?' }), lastAnswer, message({ id: 'm0', seconds: 950, text: GREETING_TEXT, fromShop: true })]);

    await expect(service.handleChat(chatWith([NEEDS_MANAGER_TAG]))).resolves.toBeNull();

    expect(sent).toEqual([{ text: ANSWER.text }]);
  });

  it('does not try the same message again after giving up on it', async () => {
    const { service, sender, sent } = createService([message({ id: 'm2', seconds: 40, text: 'а така є?' }), lastAnswer, message({ id: 'm0', seconds: 950, text: GREETING_TEXT, fromShop: true })]);
    sender.sendParts.mockRejectedValueOnce(new Error('504'));
    await expect(service.handleChat(chatWith([]))).rejects.toThrow('504');

    await service.giveUp({ chat: chatWith([]), reason: '504' });

    await expect(service.handleChat(chatWith([NEEDS_MANAGER_TAG]))).resolves.toBeNull();
    expect(sent).toEqual([]);
  });

  it('leaves an order to the senior manager until she says hello again', async () => {
    const { service, sender, sent } = createService([message({ id: 'm2', seconds: 40, text: 'а фото є?' }), lastAnswer]);

    await expect(service.handleChat(chatWith([ORDER_TAG]))).resolves.toBeNull();

    expect(sender.removeTags).not.toHaveBeenCalled();
    expect(sent).toEqual([]);
  });

  it('answers what she wrote while the bags were going out (2026-12-30)', async () => {
    const asked = message({ id: 'c1', seconds: 60, text: 'не то, інші є?' });
    const chatMessages = [asked, lastAnswer, message({ id: 'm0', seconds: 950, text: GREETING_TEXT, fromShop: true })];
    const { service, sender } = createService(chatMessages);
    await service.handleChat(chatWith([]));

    chatMessages.unshift(message({ id: 's1', seconds: 20, text: 'Шоколадна сумочка', fromShop: true }), message({ id: 'c2', seconds: 21, text: 'а чорне що є?' }));
    await service.handleChat(chatWith([]));
    await service.handleChat(chatWith([]));

    expect(sender.sendParts).toHaveBeenCalledTimes(2);
  });
});
