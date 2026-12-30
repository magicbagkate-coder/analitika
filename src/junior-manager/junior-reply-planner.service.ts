import { Injectable, Logger } from '@nestjs/common';

import type { JuniorReply } from '../claude/junior-reply-shared';
import type { OutgoingPart } from './junior-manager-sender.service';
import type { PlannedOffer } from './plan-offers';
import type { Product } from './shop-data.types';

import { dropUnfoundedDetails } from './drop-unfounded-details';
import { formatProductCard } from './format-product-card';
import { GREETING_TEXT, MAX_PHOTOS_PER_REPLY, ORDER_ACK_TEXT, VIDEO_CARD_URL } from './junior-manager.constants';
import { neutralPhotoColour, pickInsidePhoto } from './inside-photo';
import { photosOfNamedColours } from './named-colour-photos';
import { orderFormText } from './order-form';
import { callManagerForPhotos, dropPhotoPromise, photosForPromise, promisesPhoto } from './photo-promise';
import { colourWord, sameColour } from './photo-menu';
import { describeOrder, describePicked, pickByOrder } from './pick-by-order';
import { photoMark, planOffers } from './plan-offers';
import { isSendable } from './sendable-photo';
import { ShopKnowledgeService } from './shop-knowledge.service';
import { varyPhotos } from './varied-photos';

type PlanParams = { reply: JuniorReply; greeted: boolean; chatId: string; modelKey: string };
export type PlannedReply = { parts: OutgoingPart[]; reply: JuniorReply };

const OFFERS_CLOSING = 'Яка Вам ближче? 🌸';
const ONE_OFFER_CLOSING = 'Як Вам ця сумочка? 🌸';
/** «Підібрала три варіанти» is wrong once the code has left two of them. */
const COUNT = /(^|[^а-яіїєґ])(дв[аіо]|обидв[аі]|три|трьох|чотири|п['’]ять)(?![а-яіїєґ])/i;
/** «Шоколадних у нас кілька гарних. Ось кілька варіантів» (owner, 2026-12-28). */
const CLUMSY = /кілька[^]*кілька|кілька гарних(?!\s+[а-яіїєґ])/i;
const MAX_INTRO = 70;
const SENTENCE_BREAK = /(?<=[.!?…\p{Extended_Pictographic}])\s+/u;
const NEUTRAL_INTRO = 'Підібрала для Вас 🌸';
const NOTHING_TO_OFFER = 'Підберу для Вас гарні варіанти і одразу надішлю фото 🌸';
const MAX_REMEMBERED_OFFERS = 6;
const MORE_PHOTOS = /(більше|ще|інші|додаткові)\s+фото/i;
const INSIDE_OF_ANOTHER_COLOUR = 'А так виглядає всередині, на фото інший колір 🌸';
const OTHER_COLOUR_SAID = /інш(ий|ого|ому) кол/i;
/** The question belongs after the last photo: «Яка Вам ближче?» once stood both before and after the bags (2026-12-28). */
const QUESTION = /[^.!?\n\p{Extended_Pictographic}\uFE0F]*\?\s*[\p{Extended_Pictographic}\uFE0F]*/gu;

/** Turns Alina's answer into the messages to send, and remembers what each chat has already been shown. Lost on restart. */
@Injectable()
export class JuniorReplyPlannerService {
  private readonly logger = new Logger(JuniorReplyPlannerService.name);
  /** Photos already sent in each chat ("M1103#2"): the same photo went out four times in one test dialog (owner, 2026-12-14). */
  private readonly sentPhotos = new Map<string, Set<string>>();
  /** Keys of the bags suggested in each chat, the newest last: «а замшева?» is about one of them. */
  private readonly offered = new Map<string, string[]>();
  /** The last bags shown, in their order: «друга гарна» was taken for the second card, not for the second bag (rehearsal, 2026-12-30). */
  private readonly lastShown = new Map<string, string[]>();

  constructor(private readonly knowledge: ShopKnowledgeService) {}

  /** A new conversation starts from a clean slate. */
  reset(chatId: string): void {
    this.sentPhotos.delete(chatId);
    this.offered.delete(chatId);
    this.lastShown.delete(chatId);
  }

  offeredKeys(chatId: string): string[] {
    return this.offered.get(chatId) ?? [];
  }

  /** The cards of the suggested bags, without the one whose card is already shown as the known model. */
  describeOffered(params: { chatId: string; knownKey: string; picked?: string }): string {
    const { chatId, knownKey } = params;
    // With the cards of the others before her, she answered «друга гарна» about another bag (rehearsal, 2026-12-30).
    if (params.picked) return describePicked(params.picked);
    const cards = this.offeredKeys(chatId).filter((key) => key !== knownKey).map((key) => this.describeModel({ chatId, key })).filter((card) => card.length > 0);
    return [describeOrder(this.lastShown.get(chatId) ?? []), ...cards].filter((part) => part.length > 0).join('\n\n');
  }

  /** The bag «друга гарна» is about, '' when she names none. */
  pickShown(params: { chatId: string; text: string }): string {
    return pickByOrder({ text: params.text, shown: this.lastShown.get(params.chatId) ?? [] });
  }

  describeModel(params: { chatId: string; key: string }): string {
    const product = params.key ? this.knowledge.findProduct(params.key) : null;
    if (!product) return '';
    const sent = [...(this.sentPhotos.get(params.chatId) ?? [])].filter((photo) => photo.startsWith(`${product.key}#`)).map((photo) => photo.split('#')[1]);
    const sentLine = sent.length > 0 ? `\nВже надіслані клієнтці фото цієї моделі: ${sent.join(', ')} — повторно НЕ надсилай; інших фото потрібного кольору немає — не обіцяй нових, просто відповідай текстом.` : '';
    const colours = [...new Set(sent.flatMap((number) => product.photoTags?.[Number(number) - 1]?.colour ?? []))];
    const colourLine = colours.length > 0 ? `\nТи показала її в кольорі: ${colours.join(', ')} (наявність — у картці, не «уточнюй»). Обирає цю сумку — говори саме про цей колір.` : '';
    return `${formatProductCard(product)}${sentLine}${colourLine}`;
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
    const offers = planOffers({ offers: params.reply.offers ?? [], wornFirst: params.reply.isFestive === true, onShoulder: params.reply.onShoulder, mustFit: params.reply.mustFit, findProduct: (key) => this.knowledge.findProduct(key), isSent: (photo) => this.isSent(chatId, photo) });
    const chosen = { ...params.reply, modelKey: '', photosArticle: '', photoNumbers: [] };
    if (offers.length === 0) {
      this.logger.warn(`Alina suggested bags that are not in stock or not known in chat ${chatId}: ${(params.reply.offers ?? []).map((offer) => `${offer.article} ${offer.colour}`).join(', ')}`);
      return this.planAnswer({ ...params, reply: { ...chosen, offers: [], text: NOTHING_TO_OFFER, handoff: 'manager', handoffReason: 'не нашла подходящих сумок с фото, нужно подобрать' } });
    }
    this.rememberOffers(chatId, offers);
    const bags = offers.flatMap((offer): OutgoingPart[] => [{ text: offer.text }, ...(offer.photoNumber === null ? [] : this.toAttachments({ chatId, product: offer.product, numbers: [offer.photoNumber] }))]);
    const reply = offers.some((offer) => offer.photoNumber !== null) ? chosen : callManagerForPhotos(chosen);
    const statement = reply.text.replace(QUESTION, '').trim();
    const introText = this.shortIntro(statement);
    const intro: OutgoingPart[] = introText.length > 0 ? [{ text: introText }] : [];
    // Her question once named a bag that had been dropped («…чи багет?», 2026-12-28): then the neutral one goes out.
    const allShown = offers.length === (params.reply.offers ?? []).length;
    const neutral = offers.length === 1 ? ONE_OFFER_CLOSING : OFFERS_CLOSING;
    const closing = allShown && reply.question ? reply.question : neutral;
    return { reply, parts: [...intro, ...bags, { text: closing }] };
  }

  /** Only the sentence that counts the bags is dropped: «Чудово, на свято підберу щось світле 🌸» before it is a good opening (2026-12-29). */
  private shortIntro(statement: string): string {
    if (statement.length === 0) return '';
    if (CLUMSY.test(statement)) return NEUTRAL_INTRO;
    const kept = statement.split(SENTENCE_BREAK).filter((sentence) => !COUNT.test(sentence));
    if (kept.length === 0) return NEUTRAL_INTRO;
    const joined = kept.join(' ');
    return joined.length > MAX_INTRO ? kept[0] : joined;
  }

  private planAnswer(params: PlanParams): PlannedReply {
    if (this.asksColourFirst(params)) {
      const asking = { ...params.reply, text: dropPhotoPromise(params.reply.text), photosArticle: '', photoNumbers: [] };
      return { reply: asking, parts: [asking.text, asking.text.includes('?') ? '' : (asking.question ?? '')].filter((text) => text.length > 0).map((text) => ({ text })) };
    }
    const named = this.photoParts(params);
    const photos = [...named, ...this.insideParts({ ...params, alreadySending: named.length })];
    const written = photos.length === 0 && promisesPhoto(params.reply.text) ? callManagerForPhotos(params.reply) : params.reply;
    const reply = photos.length > 0 ? this.askAfterPhotos(written) : written;
    const spoken = neutralPhotoColour({ text: dropUnfoundedDetails({ text: reply.text, product: this.knowledge.findProduct(reply.modelKey || reply.photosArticle || params.modelKey) }), meant: this.meantPhotos(params), sent: named.flatMap((part) => ('attachment' in part ? [part.attachment] : [])) });
    const text: OutgoingPart[] = spoken.length > 0 ? [{ text: spoken }] : [];
    const form: OutgoingPart[] = reply.sendOrderForm ? [{ text: orderFormText(reply.payment) }] : [];
    const ack: OutgoingPart[] = reply.handoff === 'order' ? [{ text: ORDER_ACK_TEXT }] : [];
    // Her separate question used to be lost here: «Який світлий Вам ближче?» was written and never sent (2026-12-28).
    const asksLater = reply.handoff === 'none' && !reply.sendOrderForm && !reply.text.includes('?') && (reply.question ?? '').length > 0;
    const question: OutgoingPart[] = asksLater ? [{ text: reply.question ?? '' }] : [];
    return { reply, parts: [...text, ...photos, ...question, ...form, ...ack] };
  }

  private meantPhotos(params: PlanParams): string[] {
    const product = this.knowledge.findProduct(params.reply.photosArticle || params.reply.modelKey || params.modelKey);
    return product ? params.reply.photoNumbers.flatMap((n) => product.photoIds[n - 1] ?? []).map((id) => this.knowledge.photoUrl(id)) : [];
  }

  /** The photos she named; if she only promised them, the code picks them for the bag being discussed. */
  private photoParts(params: PlanParams): OutgoingPart[] {
    const { reply, chatId } = params;
    const promised = promisesPhoto(reply.text) && reply.handoff === 'none';
    const spoken = reply.modelKey || params.modelKey;
    const key = reply.photosArticle || (promised || this.offersUnseenColours({ reply, chatId, key: spoken }) ? spoken : '');
    if (key.length === 0) return [];
    const product = this.knowledge.findProduct(key);
    if (!product) {
      this.logger.warn(`Junior manager asked for photos of an unknown model "${key}"`);
      return [];
    }
    const named = reply.photoNumbers.filter((n) => isSendable(product, n) && !this.isSent(chatId, photoMark(product, n)) && typeof product.photoIds[n - 1] === 'string').slice(0, MAX_PHOTOS_PER_REPLY);
    const isSent = (photo: string): boolean => this.isSent(chatId, photo);
    const byColour = photosOfNamedColours({ product, reply, isUnsent: (n) => isSendable(product, n) && !isSent(photoMark(product, n)) });
    if (byColour && byColour.numbers.length > 0) return this.toAttachments({ chatId, product, numbers: this.fewerBeforeForm(reply, byColour.numbers) });
    const wanted = named.length > 0 ? varyPhotos({ product, numbers: named, wantsMore: MORE_PHOTOS.test(reply.text), isSent }) : [];
    const numbers = this.fewerBeforeForm(reply, wanted.length === 0 && promised ? photosForPromise({ product, isSent }) : wanted);
    return this.withInsideCaption({ parts: this.toAttachments({ chatId, product, numbers }), product, numbers, text: reply.text });
  }

  /** She asks about the size: the open bag shows what fits in better than numbers (owner's test, 2026-12-29). */
  private insideParts(params: PlanParams & { alreadySending: number }): OutgoingPart[] {
    const { reply, chatId } = params;
    const product = this.knowledge.findProduct(reply.photosArticle || reply.modelKey || params.modelKey);
    if (!reply.showInside || reply.handoff !== 'none' || reply.sendOrderForm || !product || params.alreadySending >= MAX_PHOTOS_PER_REPLY) return [];
    const inside = pickInsidePhoto({ product, isSent: (photo) => this.isSent(chatId, photo) });
    if (!inside) return [];
    const caption: OutgoingPart[] = inside.isOtherColour && !OTHER_COLOUR_SAID.test(reply.text) ? [{ text: INSIDE_OF_ANOTHER_COLOUR }] : [];
    return [...caption, ...this.toAttachments({ chatId, product, numbers: [inside.number] })];
  }

  /** Too many colours to show, or not all have a photo: she names them and waits for the answer (owner, 2026-12-28). */
  private asksColourFirst(params: PlanParams): boolean {
    const { reply } = params;
    const product = this.knowledge.findProduct(reply.photosArticle || reply.modelKey || params.modelKey);
    if (!product || reply.handoff !== 'none' || reply.sendOrderForm) return false;
    return photosOfNamedColours({ product, reply, isUnsent: () => true })?.askFirst === true;
  }

  /** «Який Вам до душі?» stood before the photos she was to choose from: the last question goes after them (owner, 2026-12-28). */
  private askAfterPhotos(reply: JuniorReply): JuniorReply {
    const sentences = reply.text.split(SENTENCE_BREAK);
    const last = sentences[sentences.length - 1];
    if (reply.handoff !== 'none' || reply.sendOrderForm || sentences.length < 2 || !last.includes('?')) return reply;
    return { ...reply, text: sentences.slice(0, -1).join(' '), question: last };
  }

  /** She is buying already: one photo is enough, the order form comes right after it (rehearsal, 2026-12-28). */
  private fewerBeforeForm(reply: JuniorReply, numbers: number[]): number[] {
    return reply.sendOrderForm ? numbers.slice(0, 1) : numbers;
  }

  /** «Чорний, шоколадний, кремовий чи білий?» about a bag she has seen no photo of: the colours are shown, not only named. */
  private offersUnseenColours(params: { reply: JuniorReply; chatId: string; key: string }): boolean {
    const product = params.key ? this.knowledge.findProduct(params.key) : null;
    const hasSeen = [...(this.sentPhotos.get(params.chatId) ?? [])].some((photo) => photo.startsWith(`${params.key}#`));
    if (!product || hasSeen || params.reply.handoff !== 'none') return false;
    return photosOfNamedColours({ product, reply: params.reply, isUnsent: () => true }) !== null;
  }

  /** An open bag of another colour among the photos she asked for must not look like a mistake. */
  private withInsideCaption(params: { parts: OutgoingPart[]; product: Product; numbers: number[]; text: string }): OutgoingPart[] {
    const { parts, product, numbers } = params;
    const tags = numbers.map((number) => product.photoTags?.[number - 1]);
    const shown = tags.find((tag) => tag && tag.view !== 'open');
    if (!shown || OTHER_COLOUR_SAID.test(params.text)) return parts;
    return parts.flatMap((part, index): OutgoingPart[] => {
      const tag = tags[index];
      return tag?.view === 'open' && !sameColour(tag.colour, colourWord(shown.colour)) ? [{ text: INSIDE_OF_ANOTHER_COLOUR }, part] : [part];
    });
  }

  private toAttachments(params: { chatId: string; product: Product; numbers: number[] }): OutgoingPart[] {
    const sent = this.sentPhotos.get(params.chatId) ?? new Set<string>();
    // Several photos of one bag: «друга» may now be the second colour.
    if (params.numbers.length > 1) this.lastShown.delete(params.chatId);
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
    if (keys.length > 1) this.lastShown.set(chatId, keys);
    this.offered.set(chatId, [...earlier, ...keys].slice(-MAX_REMEMBERED_OFFERS));
  }
}
