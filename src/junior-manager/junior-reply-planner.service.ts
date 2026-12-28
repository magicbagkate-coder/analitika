import { Injectable, Logger } from '@nestjs/common';

import type { JuniorReply } from '../claude/junior-reply-shared';
import type { OutgoingPart } from './junior-manager-sender.service';
import type { PlannedOffer } from './plan-offers';
import type { Product } from './shop-data.types';

import { formatProductCard } from './format-product-card';
import { GREETING_TEXT, MAX_PHOTOS_PER_REPLY, ORDER_ACK_TEXT, ORDER_FORM_TEXT, VIDEO_CARD_URL } from './junior-manager.constants';
import { callManagerForPhotos, photosForPromise, promisesPhoto } from './photo-promise';
import { photoMark, planOffers } from './plan-offers';
import { ShopKnowledgeService } from './shop-knowledge.service';

type PlanParams = { reply: JuniorReply; greeted: boolean; chatId: string; modelKey: string };
export type PlannedReply = { parts: OutgoingPart[]; reply: JuniorReply };

const OFFERS_CLOSING = 'Яка Вам ближче? 🌸';
const NOTHING_TO_OFFER = 'Підберу для Вас гарні варіанти і одразу надішлю фото 🌸';
const MAX_REMEMBERED_OFFERS = 4;

/** Turns Alina's answer into the messages to send, and remembers what each chat has already been shown. Lost on restart. */
@Injectable()
export class JuniorReplyPlannerService {
  private readonly logger = new Logger(JuniorReplyPlannerService.name);
  /** Photos already sent in each chat ("M1103#2"): the same photo went out four times in one test dialog (owner, 2026-12-14). */
  private readonly sentPhotos = new Map<string, Set<string>>();
  /** Keys of the bags suggested in each chat, the newest last: «а замшева?» is about one of them. */
  private readonly offered = new Map<string, string[]>();

  constructor(private readonly knowledge: ShopKnowledgeService) {}

  /** A new conversation starts from a clean slate. */
  reset(chatId: string): void {
    this.sentPhotos.delete(chatId);
    this.offered.delete(chatId);
  }

  offeredKeys(chatId: string): string[] {
    return this.offered.get(chatId) ?? [];
  }

  /** The cards of the suggested bags, without the one whose card is already shown as the known model. */
  describeOffered(params: { chatId: string; knownKey: string }): string {
    const { chatId, knownKey } = params;
    return this.offeredKeys(chatId).filter((key) => key !== knownKey).map((key) => this.describeModel({ chatId, key })).filter((card) => card.length > 0).join('\n\n');
  }

  describeModel(params: { chatId: string; key: string }): string {
    const product = params.key ? this.knowledge.findProduct(params.key) : null;
    if (!product) return '';
    const sent = [...(this.sentPhotos.get(params.chatId) ?? [])].filter((photo) => photo.startsWith(`${product.key}#`)).map((photo) => photo.split('#')[1]);
    const sentLine = sent.length > 0 ? `\nВже надіслані клієнтці фото цієї моделі: ${sent.join(', ')} — повторно НЕ надсилай; інших фото потрібного кольору немає — не обіцяй нових, просто відповідай текстом.` : '';
    return `${formatProductCard(product)}${sentLine}`;
  }

  /** Greeting and video card once per chat, then the text with its photos (or each suggested bag with its photo), the order form, the thank-you. */
  plan(params: PlanParams): PlannedReply {
    const opening: OutgoingPart[] = params.greeted ? [] : [{ text: GREETING_TEXT }, { attachment: VIDEO_CARD_URL }];
    if ((params.reply.offers ?? []).length > 0) return this.withOpening(opening, this.planSuggestions(params));
    return this.withOpening(opening, this.planAnswer(params));
  }

  private withOpening(opening: OutgoingPart[], planned: PlannedReply): PlannedReply {
    return { ...planned, parts: [...opening, ...planned.parts] };
  }

  /** The bag, its photo, the next bag, its photo, and one question at the end (owner, 2026-12-28). */
  private planSuggestions(params: PlanParams): PlannedReply {
    const { chatId } = params;
    const offers = planOffers({ offers: params.reply.offers ?? [], findProduct: (key) => this.knowledge.findProduct(key), isSent: (photo) => this.isSent(chatId, photo) });
    const chosen = { ...params.reply, modelKey: '', photosArticle: '', photoNumbers: [] };
    if (offers.length === 0) {
      this.logger.warn(`Alina suggested bags that are not in stock or not known in chat ${chatId}: ${(params.reply.offers ?? []).map((offer) => `${offer.article} ${offer.colour}`).join(', ')}`);
      return this.planAnswer({ ...params, reply: { ...chosen, offers: [], text: NOTHING_TO_OFFER, handoff: 'manager', handoffReason: 'не нашла подходящих сумок с фото, нужно подобрать' } });
    }
    this.rememberOffers(chatId, offers);
    const bags = offers.flatMap((offer): OutgoingPart[] => [{ text: offer.text }, ...(offer.photoNumber === null ? [] : this.toAttachments({ chatId, product: offer.product, numbers: [offer.photoNumber] }))]);
    const reply = offers.some((offer) => offer.photoNumber !== null) ? chosen : callManagerForPhotos(chosen);
    const intro: OutgoingPart[] = reply.text.length > 0 ? [{ text: reply.text }] : [];
    return { reply, parts: [...intro, ...bags, { text: reply.question || OFFERS_CLOSING }] };
  }

  private planAnswer(params: PlanParams): PlannedReply {
    const photos = this.photoParts(params);
    const reply = photos.length === 0 && promisesPhoto(params.reply.text) ? callManagerForPhotos(params.reply) : params.reply;
    const text: OutgoingPart[] = reply.text.length > 0 ? [{ text: reply.text }] : [];
    const form: OutgoingPart[] = reply.sendOrderForm ? [{ text: ORDER_FORM_TEXT }] : [];
    const ack: OutgoingPart[] = reply.handoff === 'order' ? [{ text: ORDER_ACK_TEXT }] : [];
    return { reply, parts: [...text, ...photos, ...form, ...ack] };
  }

  /** The photos she named; if she only promised them, the code picks them for the bag being discussed. */
  private photoParts(params: PlanParams): OutgoingPart[] {
    const { reply, chatId } = params;
    const promised = promisesPhoto(reply.text) && reply.handoff === 'none';
    const key = reply.photosArticle || (promised ? reply.modelKey || params.modelKey : '');
    if (key.length === 0) return [];
    const product = this.knowledge.findProduct(key);
    if (!product) {
      this.logger.warn(`Junior manager asked for photos of an unknown model "${key}"`);
      return [];
    }
    const named = reply.photoNumbers.filter((n) => this.isSendable(product, n) && !this.isSent(chatId, photoMark(product, n)) && typeof product.photoIds[n - 1] === 'string').slice(0, MAX_PHOTOS_PER_REPLY);
    if (named.length > 0 || !promised) return this.toAttachments({ chatId, product, numbers: named });
    return this.toAttachments({ chatId, product, numbers: photosForPromise({ product, isSent: (photo) => this.isSent(chatId, photo) }) });
  }

  private toAttachments(params: { chatId: string; product: Product; numbers: number[] }): OutgoingPart[] {
    const sent = this.sentPhotos.get(params.chatId) ?? new Set<string>();
    params.numbers.forEach((n) => sent.add(photoMark(params.product, n)));
    this.sentPhotos.set(params.chatId, sent);
    return params.numbers.map((n) => ({ attachment: this.knowledge.photoUrl(params.product.photoIds[n - 1]) }));
  }

  private isSent(chatId: string, photo: string): boolean {
    return this.sentPhotos.get(chatId)?.has(photo) ?? false;
  }

  private rememberOffers(chatId: string, offers: PlannedOffer[]): void {
    const keys = offers.map((offer) => offer.product.key);
    const earlier = this.offeredKeys(chatId).filter((key) => !keys.includes(key));
    this.offered.set(chatId, [...earlier, ...keys].slice(-MAX_REMEMBERED_OFFERS));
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
}
