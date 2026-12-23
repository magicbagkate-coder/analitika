import { Injectable, Logger, OnModuleInit } from '@nestjs/common';

import type { ClientImage, JuniorReply } from '../claude/claude-junior-manager.service';
import type { PhotoPreview } from '../claude/junior-goods-tools';
import type { Playbook, Product, RealExchange } from './shop-data.types';
import type { ChatListItem } from '../sitniks-chat-list/sitniks-chat-list.types';
import type { ChatMessage } from '../sitniks-chat-messages/sitniks-chat-messages.types';
import type { OutgoingPart } from './junior-manager-sender.service';

import type { Identification } from '../claude/identify-task';
import { guardUnknownModel } from './guard-unknown-model';
import { explainMarkdown } from './markdown-price';
import { softenEarlyClose } from './soften-early-close';
import { JuniorReplyService } from './junior-reply.service';
import { ModelRecognitionService } from './model-recognition.service';
import { AppConfigService } from '../config/app-config.service';
import { TouchVideoCompressorService } from '../touch-video-library/touch-video-compressor.service';
import { TouchVideoStoreService } from '../touch-video-library/touch-video-store.service';
import { SitniksChatMessagesService } from '../sitniks-chat-messages/sitniks-chat-messages.service';
import { formatAgentTranscript } from './format-agent-transcript';
import { formatProductCard } from './format-product-card';
import { GREETING_FRESH_MINUTES, GREETING_MARKER, GREETING_TEXT, LOOKING_TEXT, MAX_PHOTOS_PER_REPLY, MESSAGES_TO_READ, NEEDS_MANAGER_TAG, ORDER_ACK_TEXT, ORDER_FORM_TEXT, ORDER_TAG, SKIPPED_CHAT_IDS, VIDEO_CARD_FILE_ID, VIDEO_CARD_URL } from './junior-manager.constants';
import { JuniorManagerSenderService } from './junior-manager-sender.service';
import { findPendingTurn } from './pending-client-turn';
import { describeGoldenAnswers } from './golden-answers';
import { dropPlaceholders } from './drop-placeholders';
import { findGoldenAnswers, findSimilarReplies } from './similar-replies';
import { sniffImageType } from './sniff-image-type';
import { searchProducts } from './product-search';
import { ShopKnowledgeService } from './shop-knowledge.service';

const MAX_CLIENT_IMAGES = 2;
const SIMILAR_REPLIES = 6;
const GOLDEN_ANSWERS = 5;
const PLAYBOOKS_PER_TURN = 3;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const IMAGE_TIMEOUT_MS = 15_000;

/** One chat, one turn: if the client is waiting, Alina answers; an order or a hard question goes to a person. */
@Injectable()
export class JuniorManagerChatService implements OnModuleInit {
  private readonly logger = new Logger(JuniorManagerChatService.name);
  /** The client message each chat was last answered at: a failed send must not make the agent answer twice. */
  private readonly answeredAt = new Map<string, string>();
  /** The model each chat is about, once Alina is sure of it: a screenshot is not re-read every turn. Lost on restart. */
  private readonly modelByChat = new Map<string, string>();
  /** Photos already sent in each chat ("M1103#2"): the same photo went out four times in one test dialog (owner, 2026-12-14). */
  private readonly sentPhotos = new Map<string, Set<string>>();
  /** The video card being uploaded for each chat: the answer waits for it, the recognition does not. */
  private readonly videoSending = new Map<string, Promise<number>>();

  constructor(
    private readonly appConfig: AppConfigService,
    private readonly messagesService: SitniksChatMessagesService,
    private readonly knowledge: ShopKnowledgeService,
    private readonly replies: JuniorReplyService,
    private readonly identifier: ModelRecognitionService,
    private readonly sender: JuniorManagerSenderService,
    private readonly videoStore: TouchVideoStoreService,
    private readonly videoCompressor: TouchVideoCompressorService,
  ) {}

  /** The compressed video card is made once, in the background; until it exists the original is sent. */
  onModuleInit(): void {
    void this.videoCompressor.ensureCompressed(VIDEO_CARD_FILE_ID);
  }

  /** True when nothing more is due in this chat until a new message comes (so the clock may skip it till then). */
  async handleChat(listed: ChatListItem): Promise<boolean> {
    let chat = listed;
    if (chat.userId === undefined || SKIPPED_CHAT_IDS.includes(chat.id)) return true;
    const handedOver = chat.tags.includes(ORDER_TAG) || chat.tags.includes(NEEDS_MANAGER_TAG);
    const testMode = this.appConfig.getJuniorResetTagsOnNewConversation();
    if (handedOver && !testMode) return true;
    const messages = await this.readMessages(chat.id);
    const greetingFreshMs = this.appConfig.getJuniorGreetingFreshMinutes(GREETING_FRESH_MINUTES) * 60_000;
    const turn = findPendingTurn({ messagesNewestFirst: messages, clientId: String(chat.userId), now: new Date(), greetingFreshMs });
    // The greeting does not wait for her to finish typing (owner, 2026-12-11: «они должны её не ждать»).
    if (!turn.due && turn.reason === 'client-typing') {
      await this.greetEarly({ chatId: chat.id, turn, testMode });
      return false;
    }
    if (!turn.due) return true;
    const hasPhoto = turn.clientMessages.some((message) => message.messageType === 'image');
    // Test status (owner, 2026-12-16): a new test starts when she says hello again — greeting, video card, clean slate; between
    // her hellos it is one conversation, however many screenshots («не через каждое сообщение»).
    const greeted = this.isGreeted({ turn, testMode });
    if (handedOver && !(testMode && turn.helloPending)) return true;
    if (handedOver) chat = await this.sender.removeTags({ chat, tags: [ORDER_TAG, NEEDS_MANAGER_TAG] });
    if (this.answeredAt.get(chat.id) === messages[0].id) return true;
    // A new conversation starts from a clean slate: last time's model must not stick to a new request.
    if (!greeted) this.modelByChat.delete(chat.id);
    if (!greeted) this.sentPhotos.delete(chat.id);
    // The greeting and the video card go out at once (owner, 2026-12-10: «чего так долго?»): recognising a photo takes a minute.
    const live = this.appConfig.getJuniorManagerMode() === 'live';
    if (live && !greeted) await this.sendGreeting(chat.id);
    const newestClientId = turn.clientMessages[turn.clientMessages.length - 1].id;
    // While the photo is recognised she should not wait in silence (owner, 2026-12-10: «долго, что происходит?»).
    // A retry after a failure must not say «Хвилинку» twice.
    const alreadyLooking = messages.some((message) => (message.text ?? '').trim() === LOOKING_TEXT && Date.parse(message.createdAt) > Date.parse(turn.clientMessages[turn.clientMessages.length - 1].createdAt));
    if (live && hasPhoto && !alreadyLooking) await this.sender.sendParts({ chatId: chat.id, parts: [{ text: LOOKING_TEXT }] });

    const transcript = formatAgentTranscript({ messagesNewestFirst: messages, clientId: String(chat.userId) });
    // A new photo is looked at alone (two screenshots once got mixed up, 2026-12-10); without one, her latest photo stays in view
    // (after «Ні, це не така» she once said the photo was not showing).
    const clientId = String(chat.userId);
    const earlier = [...messages].reverse().filter((message) => !message.managerName && message.sentBy === clientId && message.messageType === 'image');
    const clientImages = await this.downloadImages(hasPhoto ? turn.clientMessages : earlier.slice(-1));
    const lookup = (params: { query: string; maxPrice?: number }): string => this.lookup(params);
    const previews = (article: string): PhotoPreview[] => this.previewsOf(article);
    // One identification per client turn: she asked the strongest model three times in a row once (2026-12-10).
    // A new photo is always recognised first, by code: left to her, she once described another bag (2026-12-10).
    let identified: Promise<Identification> | null = hasPhoto && clientImages.length > 0 ? this.identifier.identify({ question: 'Яку сумку з нашої наявності клієнтка показує на фото?', transcript, clientImages, lookup, previews }) : null;
    const recognition = identified ? await identified : null;
    if (recognition) this.logger.log(`Alina identification in chat ${chat.id}: ${recognition.text.slice(0, 500)}`);
    // The recognised model goes into the conversation at once: its card (price, size, colours, photo numbers per colour) lets Alina
    // answer in one step instead of searching and paging photos herself (2026-12-11: 3-5 paid steps per answer). A new photo that is
    // not recognised clears the old model, so its facts are not carried over to another bag.
    if (recognition?.sure && this.knowledge.findProduct(recognition.modelKey)) this.modelByChat.set(chat.id, recognition.modelKey);
    if (recognition && !recognition.sure) this.modelByChat.delete(chat.id);
    const candidate = recognition && !recognition.sure && recognition.modelKey ? this.knowledge.findProduct(recognition.modelKey) : null;
    const identification = recognition ? `${recognition.text}${candidate ? `\nКАРТКА КАНДИДАТА (не підтверджено, лише щоб показати 1 фото і спитати "Ця модель?"):\n${formatProductCard(candidate)}` : ''}` : '';
    const golden = this.findGolden(turn.clientMessages);
    const similar = golden.length > 0 ? golden : this.findSimilar(turn.clientMessages);
    // Known before she writes: a model from earlier in the chat, or one the recognition found or offers as a candidate.
    const modelKnown = this.modelByChat.has(chat.id) || Boolean(recognition?.modelKey);
    const written = await this.replies.replyToClient({
      identification,
      similarReplies: golden.length > 0 ? describeGoldenAnswers(golden) : this.describeSimilarReplies(similar),
      lastClientText: turn.clientMessages.map((message) => (message.text ?? '').trim()).filter((text) => text.length > 0).join(' / '),
      transcript,
      greetingSent: !greeted,
      knownModel: this.describeKnownModel(chat.id),
      playbooks: this.selectPlaybooks(similar),
      clientImages,
      lookup,
      previews,
      escalations: {
        // Without her photo the strongest model has nothing to look at: no call, no cost.
        identify: (question) => (clientImages.length === 0 ? Promise.resolve('Фото клієнтки немає. ДІЯ: попроси її надіслати фото або назву/ціну з допису.') : (identified ??= this.identifier.identify({ question, transcript, clientImages, lookup, previews })).then((found) => found.text)),
      },
    });
    // She may have written again while Alina was thinking: then the next tick answers everything together (2026-12-09).
    if (this.newestClientMessageId(await this.readMessages(chat.id), String(chat.userId)) !== newestClientId) return false;

    this.answeredAt.set(chat.id, messages[0].id);
    const guarded = guardUnknownModel({ reply: dropPlaceholders(written), modelKnown, clientText: turn.clientMessages.map((message) => message.text ?? '').join(' ') });
    if (guarded.stripped) this.logger.warn(`Alina named a bag nobody identified in chat ${chat.id} (${written.photosArticle || written.modelKey}): photos and model dropped`);
    const spokenModel = guarded.reply.modelKey || guarded.reply.photosArticle || this.modelByChat.get(chat.id) || '';
    const unhurried = softenEarlyClose({ reply: guarded.reply, clientText: this.clientTextSinceGreeting(messages, clientId) });
    const reply = explainMarkdown({ reply: unhurried, product: this.knowledge.findProduct(spokenModel) });
    if (reply.modelKey && this.knowledge.findProduct(reply.modelKey)) this.modelByChat.set(chat.id, reply.modelKey);
    const parts = this.planParts({ reply, greeted: greeted || live, chatId: chat.id });
    if (!live) {
      await this.sender.notifyOwner({ chat, title: 'черновик (не отправлено)', details: this.describeParts(parts) });
      return true;
    }
    // The video card uploads while she thinks; the answer follows it, so the video is not left behind the text.
    await this.videoSending.get(chat.id);
    this.videoSending.delete(chat.id);
    await this.sender.sendParts({ chatId: chat.id, parts });
    await this.handOver({ chat, reply });
    return true;
  }

  /** A greeting is "done" when it is fresh; in the test status her new «Добрий день» starts a new conversation that needs its own. */
  private isGreeted(params: { turn: { greeted: boolean; helloPending: boolean }; testMode: boolean }): boolean {
    return params.turn.greeted && !(params.testMode && params.turn.helloPending);
  }

  private async greetEarly(params: { chatId: string; turn: { greeted: boolean; helloPending: boolean }; testMode: boolean }): Promise<void> {
    if (this.appConfig.getJuniorManagerMode() !== 'live' || this.isGreeted(params)) return;
    await this.sendGreeting(params.chatId);
  }

  /** The text greeting goes out at once; the video card (15-20 s to upload in Sitniks) is left to finish on its own. */
  private async sendGreeting(chatId: string): Promise<void> {
    const card = this.appConfig.getJuniorVideoCard();
    await this.sender.sendParts({ chatId, parts: [{ text: GREETING_TEXT }] });
    if (card.mode === 'off') return;
    if (card.mode === 'link') {
      await this.sender.sendParts({ chatId, parts: [{ text: card.link }] });
      return;
    }
    const video = this.videoStore.buildSendUrl(VIDEO_CARD_FILE_ID).then((attachment) => this.sender.sendParts({ chatId, parts: [{ attachment }] })).catch((error: Error) => {
      this.logger.warn(`Could not send the video card to chat ${chatId}: ${error.message}`);
      return 0;
    });
    this.videoSending.set(chatId, video);
  }

  /** After the last failed try: the chat goes to a person and the owner hears why. */
  async giveUp(params: { chat: ChatListItem; reason: string }): Promise<void> {
    await this.sender.addTag({ chat: params.chat, tag: NEEDS_MANAGER_TAG });
    await this.sender.notifyOwner({ chat: params.chat, title: 'не смогла ответить после 3 попыток — нужен менеджер', details: params.reason.slice(0, 300) });
  }

  /** Everything she wrote in this conversation: a wish to buy said two messages ago still counts. */
  private clientTextSinceGreeting(messagesNewestFirst: ChatMessage[], clientId: string): string {
    const isClient = (message: ChatMessage): boolean => !message.managerName && message.sentBy === clientId;
    const greeting = messagesNewestFirst.findIndex((message) => !isClient(message) && (message.text ?? '').includes(GREETING_MARKER));
    // Her message that caused the greeting is older than the greeting itself: the messages right before it belong here too.
    const before = messagesNewestFirst.findIndex((message, index) => index > greeting && !isClient(message));
    const current = greeting === -1 || before === -1 ? messagesNewestFirst : messagesNewestFirst.slice(0, before);
    return current.filter(isClient).map((message) => message.text ?? '').join(' / ');
  }

  private newestClientMessageId(messagesNewestFirst: ChatMessage[], clientId: string): string | undefined {
    return messagesNewestFirst.find((message) => !message.managerName && message.sentBy === clientId)?.id;
  }

  private async readMessages(chatId: string): Promise<ChatMessage[]> {
    return (await this.messagesService.listMessages({ chatId, limit: MESSAGES_TO_READ })).data;
  }

  /** The ideal answers closest to what she wrote now; the raw manager replies are only a fallback (owner, 2026-12-23). */
  private findGolden(clientMessages: ChatMessage[]): RealExchange[] {
    const clientText = clientMessages.map((message) => message.text ?? '').join(' ');
    return findGoldenAnswers({ exchanges: this.knowledge.getData().golden, clientText, limit: GOLDEN_ANSWERS });
  }

  /** The real answers of our managers closest to what she wrote now. */
  private findSimilar(clientMessages: ChatMessage[]): RealExchange[] {
    const clientText = clientMessages.map((message) => message.text ?? '').join(' ');
    return findSimilarReplies({ exchanges: this.knowledge.getData().exchanges, clientText, limit: SIMILAR_REPLIES });
  }

  /** Not all 22 situations every turn (80% of the prompt): the few the closest real exchanges belong to, first_reply when nothing is close. */
  private selectPlaybooks(similar: RealExchange[]): Playbook[] {
    const counts = new Map<string, number>();
    similar.forEach((exchange) => counts.set(exchange.situation, (counts.get(exchange.situation) ?? 0) + 1));
    const wanted = [...counts.entries()].sort((first, second) => second[1] - first[1]).slice(0, PLAYBOOKS_PER_TURN).map(([situation]) => situation);
    const all = this.knowledge.getData().playbooks;
    const chosen = all.filter((playbook) => wanted.includes(playbook.situation));
    return chosen.length > 0 ? chosen : all.filter((playbook) => playbook.situation === 'first_reply');
  }

  /** Owner, 2026-12-10: «обучи её лучше» — the real answers of our managers to the closest client messages, shown every turn. */
  private describeSimilarReplies(found: RealExchange[]): string {
    if (found.length === 0) return '';
    const lines = found.map((item) => `Клієнтка: ${item.client}\nМенеджерка: ${item.manager}`).join('\n\n');
    return `ЯК НАШІ НАЙКРАЩІ МЕНЕДЖЕРИ ВІДПОВІДАЛИ НА СХОЖЕ (реальні продажі). Відповідай у такому ж стилі й довжині, трохи влучніше; факти — тільки з даних:\n${lines}\n\n`;
  }

  private describeKnownModel(chatId: string): string {
    const key = this.modelByChat.get(chatId);
    const product = key ? this.knowledge.findProduct(key) : null;
    if (!product) return '';
    const sent = [...(this.sentPhotos.get(chatId) ?? [])].filter((photo) => photo.startsWith(`${product.key}#`)).map((photo) => photo.split('#')[1]);
    const sentLine = sent.length > 0 ? `\nВже надіслані клієнтці фото цієї моделі: ${sent.join(', ')} — повторно НЕ надсилай; інших фото потрібного кольору немає — не обіцяй нових, просто відповідай текстом.` : '';
    return `${formatProductCard(product)}${sentLine}`;
  }

  /** The client's newest photos, fetched by the server itself; one that fails is skipped, not fatal. */
  private async downloadImages(clientMessages: ChatMessage[]): Promise<ClientImage[]> {
    const urls = clientMessages.filter((message) => message.messageType === 'image' && message.attachmentUrl).map((message) => message.attachmentUrl as string).slice(-MAX_CLIENT_IMAGES);
    const images = await Promise.all(urls.map((url) => this.downloadImage(url)));
    return images.filter((image): image is ClientImage => image !== null);
  }

  private async downloadImage(url: string): Promise<ClientImage | null> {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS) });
      const bytes = Buffer.from(await response.arrayBuffer());
      const mediaType = sniffImageType(bytes);
      if (!response.ok || !mediaType || bytes.length > MAX_IMAGE_BYTES) return null;
      return { mediaType, data: bytes.toString('base64') };
    } catch (error) {
      this.logger.warn(`Could not download a client photo: ${(error as Error).message}`);
      return null;
    }
  }

  private lookup(params: { query: string; maxPrice?: number }): string {
    const found = searchProducts({ products: this.knowledge.getData().products, query: params.query, maxPrice: params.maxPrice });
    return found.length === 0 ? 'Нічого не знайдено в наявності.' : found.map(formatProductCard).join('\n\n');
  }

  /** Greeting and video card once per chat, then the text, the photos one by one, the order form, the thank-you. */
  private planParts(params: { reply: JuniorReply; greeted: boolean; chatId: string }): OutgoingPart[] {
    const { reply } = params;
    const opening: OutgoingPart[] = params.greeted ? [] : [{ text: GREETING_TEXT }, { attachment: VIDEO_CARD_URL }];
    const text: OutgoingPart[] = reply.text.length > 0 ? [{ text: reply.text }] : [];
    const form: OutgoingPart[] = reply.sendOrderForm ? [{ text: ORDER_FORM_TEXT }] : [];
    const ack: OutgoingPart[] = reply.handoff === 'order' ? [{ text: ORDER_ACK_TEXT }] : [];
    return [...opening, ...text, ...this.photoParts(reply, params.chatId), ...form, ...ack];
  }

  private photoParts(reply: JuniorReply, chatId: string): OutgoingPart[] {
    if (reply.photoNumbers.length === 0 || reply.photosArticle.length === 0) return [];
    const product = this.knowledge.findProduct(reply.photosArticle);
    if (!product) {
      this.logger.warn(`Junior manager asked for photos of an unknown model "${reply.photosArticle}"`);
      return [];
    }
    const sent = this.sentPhotos.get(chatId) ?? new Set<string>();
    const fresh = reply.photoNumbers.filter((n) => this.isSendable(product, n) && !sent.has(`${product.key}#${n}`) && typeof product.photoIds[n - 1] === 'string').slice(0, MAX_PHOTOS_PER_REPLY);
    fresh.forEach((n) => sent.add(`${product.key}#${n}`));
    this.sentPhotos.set(chatId, sent);
    return fresh.map((n) => ({ attachment: this.knowledge.photoUrl(product.photoIds[n - 1]) }));
  }

  /** Catalogue photos with their tags, so Alina can ask for a colour or an open bag. */
  private previewsOf(article: string): PhotoPreview[] {
    const product = this.knowledge.findProduct(article);
    if (product && product.photoIds.length === 0) return this.arrivalPreviews(product);
    return (product?.photoIds ?? []).map((id, index) => ({ source: { type: 'url' as const, url: this.knowledge.previewUrl(id) }, colour: product?.photoTags?.[index]?.colour, view: product?.photoTags?.[index]?.view, sameModel: product?.photoTags?.[index]?.sameModel }));
  }

  /** For a model with no catalogue photo: its arrival photos, shown to the recognising model only. */
  private arrivalPreviews(product: Product): PhotoPreview[] {
    return (product.recognitionFiles ?? []).flatMap((file): PhotoPreview[] => {
      const bytes = this.knowledge.readArrivalPhoto(file);
      return bytes ? [{ source: { type: 'base64', media_type: 'image/jpeg', data: bytes.toString('base64') }, reference: true }] : [];
    });
  }

  /**
   * The code-level guard behind the colour rule (owner, 2026-12-11: a blue bag went out in a list of black/brown): a tagged photo of a
   * colour we do not sell, or with no bag, is never sent. The inside of the bag (open, detail) may be of another colour, but an open-bag
   * shot only if the strong model confirmed it is this model (owner, 2026-12-11: «это другая модель»).
   */
  private isSendable(product: Product, number: number): boolean {
    const tag = product.photoTags?.[number - 1];
    if (!tag) return true;
    if (tag.view === 'open') return tag.sameModel === 'yes';
    if (tag.view === 'detail') return tag.colour !== 'NONE';
    return tag.colour !== 'OTHER' && tag.colour !== 'NONE';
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
