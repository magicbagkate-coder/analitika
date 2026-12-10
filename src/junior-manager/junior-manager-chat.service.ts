import { Injectable, Logger } from '@nestjs/common';

import type { JuniorReply } from '../claude/claude-junior-manager.service';
import type { ChatListItem } from '../sitniks-chat-list/sitniks-chat-list.types';
import type { ChatMessage } from '../sitniks-chat-messages/sitniks-chat-messages.types';
import type { OutgoingPart } from './junior-manager-sender.service';

import { ClaudeJuniorManagerService } from '../claude/claude-junior-manager.service';
import { ClaudePhotoExpertService } from '../claude/claude-photo-expert.service';
import { formatTranscript } from '../claude/transcript-formatter';
import { AppConfigService } from '../config/app-config.service';
import { SitniksChatMessagesService } from '../sitniks-chat-messages/sitniks-chat-messages.service';
import { formatProductCard } from './format-product-card';
import { GREETING_TEXT, MAX_PHOTOS_PER_REPLY, MESSAGES_TO_READ, NEEDS_MANAGER_TAG, ORDER_ACK_TEXT, ORDER_FORM_TEXT, ORDER_TAG, SKIPPED_CHAT_IDS, VIDEO_CARD_URL } from './junior-manager.constants';
import { JuniorManagerSenderService } from './junior-manager-sender.service';
import { findPendingTurn } from './pending-client-turn';
import { searchProducts } from './product-search';
import { ShopKnowledgeService } from './shop-knowledge.service';

const MAX_CLIENT_IMAGES = 2;

/** One chat, one turn: if the client is waiting, Alina answers; an order or a hard question goes to a person. */
@Injectable()
export class JuniorManagerChatService {
  private readonly logger = new Logger(JuniorManagerChatService.name);
  /** The client message each chat was last answered at: a failed send must not make the agent answer twice. */
  private readonly answeredAt = new Map<string, string>();
  /** The model each chat is about, once Alina is sure of it: a screenshot is not re-read every turn. Lost on restart. */
  private readonly modelByChat = new Map<string, string>();

  constructor(
    private readonly appConfig: AppConfigService,
    private readonly messagesService: SitniksChatMessagesService,
    private readonly knowledge: ShopKnowledgeService,
    private readonly claude: ClaudeJuniorManagerService,
    private readonly photoExpert: ClaudePhotoExpertService,
    private readonly sender: JuniorManagerSenderService,
  ) {}

  async handleChat(chat: ChatListItem): Promise<void> {
    if (chat.tags.includes(ORDER_TAG) || chat.tags.includes(NEEDS_MANAGER_TAG) || chat.userId === undefined || SKIPPED_CHAT_IDS.includes(chat.id)) return;
    const messages = await this.readMessages(chat.id);
    const turn = findPendingTurn({ messagesNewestFirst: messages, clientId: String(chat.userId), now: new Date() });
    if (!turn.due || this.answeredAt.get(chat.id) === messages[0].id) return;

    const reply = await this.claude.replyToClient({
      transcript: formatTranscript(messages),
      knownModel: this.describeKnownModel(chat.id),
      playbooks: this.knowledge.getData().playbooks,
      imageUrls: this.collectImages(turn.clientMessages),
      lookup: (params) => this.lookup(params),
      expert: (params) => this.askPhotoExpert(params),
      previews: (article) => (this.knowledge.findProduct(article)?.photoIds ?? []).map((id) => this.knowledge.previewUrl(id)),
    });
    // She may have written again while Alina was thinking: then the next tick answers everything together (2026-12-09).
    if ((await this.readMessages(chat.id))[0]?.id !== messages[0].id) return;

    this.answeredAt.set(chat.id, messages[0].id);
    if (reply.modelKey && this.knowledge.findProduct(reply.modelKey)) this.modelByChat.set(chat.id, reply.modelKey);
    const parts = this.planParts({ reply, greeted: turn.greeted });
    if (this.appConfig.getJuniorManagerMode() === 'dry-run') {
      await this.sender.notifyOwner({ chat, title: 'черновик (не отправлено)', details: this.describeParts(parts) });
      return;
    }
    await this.sender.sendParts({ chatId: chat.id, parts });
    await this.handOver({ chat, reply });
  }

  private async readMessages(chatId: string): Promise<ChatMessage[]> {
    return (await this.messagesService.listMessages({ chatId, limit: MESSAGES_TO_READ })).data;
  }

  private async askPhotoExpert(params: { article: string; question: string }): Promise<string> {
    const photoUrls = (this.knowledge.findProduct(params.article)?.photoIds ?? []).map((id) => this.knowledge.expertPhotoUrl(id));
    const result = await this.photoExpert.answerFromPhotos({ question: params.question, photoUrls });
    return result.sure ? `Експерт уважно подивився фото і впевнений: ${result.answer}` : `Експерт не впевнений (${result.answer}). Не відповідай на це сама: "уточню" і handoff=manager.`;
  }

  private describeKnownModel(chatId: string): string {
    const key = this.modelByChat.get(chatId);
    const product = key ? this.knowledge.findProduct(key) : null;
    return product ? formatProductCard(product) : '';
  }

  private collectImages(clientMessages: ChatMessage[]): string[] {
    return clientMessages
      .filter((message) => message.messageType === 'image' && typeof message.attachmentUrl === 'string')
      .map((message) => message.attachmentUrl as string)
      .slice(-MAX_CLIENT_IMAGES);
  }

  private lookup(params: { query: string; maxPrice?: number }): string {
    const found = searchProducts({ products: this.knowledge.getData().products, query: params.query, maxPrice: params.maxPrice });
    return found.length === 0 ? 'Нічого не знайдено в наявності.' : found.map(formatProductCard).join('\n\n');
  }

  /** Greeting and video card once per chat, then the text, the photos one by one, the order form, the thank-you. */
  private planParts(params: { reply: JuniorReply; greeted: boolean }): OutgoingPart[] {
    const { reply } = params;
    const opening: OutgoingPart[] = params.greeted ? [] : [{ text: GREETING_TEXT }, { attachment: VIDEO_CARD_URL }];
    const text: OutgoingPart[] = reply.text.length > 0 ? [{ text: reply.text }] : [];
    const form: OutgoingPart[] = reply.sendOrderForm ? [{ text: ORDER_FORM_TEXT }] : [];
    const ack: OutgoingPart[] = reply.handoff === 'order' ? [{ text: ORDER_ACK_TEXT }] : [];
    return [...opening, ...text, ...this.photoParts(reply), ...form, ...ack];
  }

  private photoParts(reply: JuniorReply): OutgoingPart[] {
    if (reply.photoNumbers.length === 0 || reply.photosArticle.length === 0) return [];
    const product = this.knowledge.findProduct(reply.photosArticle);
    if (!product) {
      this.logger.warn(`Junior manager asked for photos of an unknown model "${reply.photosArticle}"`);
      return [];
    }
    const ids = reply.photoNumbers.map((n) => product.photoIds[n - 1]).filter((id): id is string => typeof id === 'string');
    return ids.slice(0, MAX_PHOTOS_PER_REPLY).map((id) => ({ attachment: this.knowledge.photoUrl(id) }));
  }

  private async handOver(params: { chat: ChatListItem; reply: JuniorReply }): Promise<void> {
    const { chat, reply } = params;
    if (reply.handoff === 'none') return;
    const isOrder = reply.handoff === 'order';
    await this.sender.addTag({ chat, tag: isOrder ? ORDER_TAG : NEEDS_MANAGER_TAG });
    await this.sender.notifyOwner({ chat, title: isOrder ? 'клиентка заполнила анкету — нужны реквизиты' : 'нужен менеджер', details: reply.handoffReason });
  }

  private describeParts(parts: OutgoingPart[]): string {
    return parts.map((part) => ('text' in part ? part.text : `[вложение] ${part.attachment}`)).join('\n—\n');
  }
}
