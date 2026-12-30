import type { JuniorReply } from '../claude/junior-reply-shared';
import type { Product } from './shop-data.types';
import type { ShopKnowledgeService } from './shop-knowledge.service';

import { JuniorReplyPlannerService } from './junior-reply-planner.service';
import { planOffers } from './plan-offers';

const PRODUCTS: Product[] = [
  { key: 'C1157H', title: '', names: ['BALINA шопер чорний шкіра C1157H BLACK'], price: 3600, size: null, colours: [{ variant: 'C1157H BLACK', available: 2, price: 3600 }, { variant: 'C1157H COFFEE', available: 1, price: 3600 }], photoIds: ['c1', 'c2', 'c3'], photoTags: [{ colour: 'COFFEE', view: 'front' }, { colour: 'BLACK', view: 'on_model' }, { colour: 'BLACK', view: 'front' }] },
  { key: 'M1200', title: '', names: ['BALINA тоут чорний замш M1200 BLACK'], price: 2950, size: null, colours: [{ variant: 'M1200 BLACK', available: 1, price: 2950 }], photoIds: ['m1'], photoTags: [{ colour: 'BLACK', view: 'front' }] },
  { key: 'Y2689-F', title: '', names: ['BALINA тоут чорний замш Y2689-F BLACK'], price: 2950, size: null, colours: [{ variant: 'Y2689-F BLACK', available: 1, price: 2950 }], photoIds: ['y1'], photoTags: [{ colour: 'OTHER', view: 'front' }] },
];
const REPLY: JuniorReply = { text: 'Так, є гарні варіанти 🖤', offers: [], question: 'Який Вам ближче? 🌸', modelKey: '', photosArticle: '', photoNumbers: [], sendOrderForm: false, handoff: 'none', handoffReason: '' };
const offer = (article: string, colour = 'BLACK') => ({ text: `Сумка ${article.length}`, article, colour });

function createPlanner(): JuniorReplyPlannerService {
  const knowledge = { findProduct: (key: string) => PRODUCTS.find((product) => product.key === key) ?? null, photoUrl: (id: string) => `url/${id}` };
  return new JuniorReplyPlannerService(knowledge as unknown as ShopKnowledgeService);
}
const plan = (planner: JuniorReplyPlannerService, reply: JuniorReply, modelKey = '') => planner.plan({ reply, greeted: true, chatId: 'chat', modelKey });

describe('JuniorReplyPlannerService', () => {
  it('sends each suggested bag as its own message with its photo right after it', () => {
    const { parts, reply } = plan(createPlanner(), { ...REPLY, offers: [{ text: 'Шопер — 3600 грн', article: 'C1157H', colour: 'BLACK' }, { text: 'Замшевий тоут — 2950 грн', article: 'M1200', colour: 'BLACK' }] });

    expect(parts).toEqual([{ text: 'Так, є гарні варіанти 🖤' }, { text: 'Шопер — 3600 грн' }, { attachment: 'url/c3' }, { text: 'Замшевий тоут — 2950 грн' }, { attachment: 'url/m1' }, { text: 'Який Вам ближче? 🌸' }]);
    expect(reply.handoff).toBe('none');
  });

  it('drops a suggestion with no photo of that colour while another one has it', () => {
    const { parts } = plan(createPlanner(), { ...REPLY, question: 'Тоут чи шопер?', offers: [offer('Y2689-F'), offer('M1200')] });

    expect(parts.filter((part) => 'attachment' in part)).toEqual([{ attachment: 'url/m1' }]);
    expect(parts).toHaveLength(4);
    expect(parts[3]).toEqual({ text: 'Як Вам ця сумочка? 🌸' });
  });

  it('calls a manager when none of the suggested bags has a photo or is in stock', () => {
    expect(plan(createPlanner(), { ...REPLY, offers: [offer('Y2689-F')] }).reply.handoff).toBe('manager');
    expect(plan(createPlanner(), { ...REPLY, offers: [offer('M1200', 'RED')] }).reply.handoff).toBe('manager');
  });

  it('does not repeat a photo and remembers what was suggested until the conversation is reset', () => {
    const planner = createPlanner();
    plan(planner, { ...REPLY, offers: [offer('C1157H')] });

    expect(planner.offeredKeys('chat')).toEqual(['C1157H']);
    expect(planner.describeOffered({ chatId: 'chat', knownKey: '' })).toContain('Ключ моделі: C1157H');
    expect(plan(planner, { ...REPLY, offers: [offer('C1157H')] }).parts).toContainEqual({ attachment: 'url/c2' });
    planner.reset('chat');
    expect(planner.offeredKeys('chat')).toEqual([]);
  });

  it('knows which of the bags shown last «друга» is, until the conversation is reset (2026-12-30)', () => {
    const planner = createPlanner();
    plan(planner, { ...REPLY, offers: [offer('C1157H'), offer('M1200')] });
    expect(planner.pickShown({ chatId: 'chat', text: 'друга гарна' })).toBe('M1200');
    expect(planner.describeOffered({ chatId: 'chat', knownKey: '' })).toContain('перша — C1157H, друга — M1200');
    const picked = planner.describeOffered({ chatId: 'chat', knownKey: 'M1200', picked: 'M1200' });
    expect(picked).toContain('це M1200');
    expect(picked).not.toContain('C1157H');
    planner.reset('chat');
    expect(planner.pickShown({ chatId: 'chat', text: 'друга гарна' })).toBe('');
  });

  it('picks the photos itself when the text promises them without numbers', () => {
    const { parts, reply } = plan(createPlanner(), { ...REPLY, text: 'Звісно, надсилаю фото 🌸' }, 'C1157H');

    expect(parts).toEqual([{ text: 'Звісно, надсилаю фото 🌸' }, { attachment: 'url/c3' }, { attachment: 'url/c1' }, { text: REPLY.question }]);
    expect(reply.handoff).toBe('none');
  });

  it('does not suggest a bag her laptop does not fit in (2026-12-29)', () => {
    PRODUCTS.push({ ...PRODUCTS[1], key: 'BIG', photoIds: ['b1'], size: 'ширина 38 см, висота 37 см' }, { ...PRODUCTS[1], key: 'SMALL', photoIds: ['s1'], size: 'ширина 25 см, висота 16 см' });
    const { parts } = plan(createPlanner(), { ...REPLY, mustFit: { long: 37, short: 25 }, offers: [offer('SMALL'), offer('BIG')] });
    PRODUCTS.splice(-2);

    expect(parts.filter((part) => 'attachment' in part)).toEqual([{ attachment: 'url/b1' }]);
  });

  it('shows the open bag with the size, and the question after it', () => {
    const bag: Product = { ...PRODUCTS[1], key: '8911', photoIds: ['i1', 'i2'], photoTags: [{ colour: 'BLACK', view: 'front' }, { colour: 'RED', view: 'open', sameModel: 'yes' }] };
    PRODUCTS.push(bag);
    const { parts } = plan(createPlanner(), { ...REPLY, text: 'Ширина 22 см, висота 13 см 🖤 Як Вам він?', question: '', modelKey: '8911', showInside: true });
    PRODUCTS.pop();

    expect(parts).toEqual([{ text: 'Ширина 22 см, висота 13 см 🖤' }, { text: 'А так виглядає всередині, на фото інший колір 🌸' }, { attachment: 'url/i2' }, { text: 'Як Вам він?' }]);
  });

  it('never leaves «надсилаю фото» without a photo: a manager is called', () => {
    const { parts, reply } = plan(createPlanner(), { ...REPLY, text: 'Звісно, надсилаю фото 🌸' });

    expect(parts).toEqual([{ text: 'Звісно, надішлю фото 🌸' }]);
    expect(reply.handoff).toBe('manager');
  });

  it('does not take «підкажіть назву, і я надішлю фото» for a promise', () => {
    const text = 'Підкажіть, будь ласка, назву або ціну рюкзака з допису — я одразу надішлю фото і всі деталі 🌸';

    expect(plan(createPlanner(), { ...REPLY, text }).reply.handoff).toBe('none');
  });

  it('sends the separate question after the photos, unless the text already asks (2026-12-28)', () => {
    const question = 'Як Вам така? 🌸';
    expect(plan(createPlanner(), { ...REPLY, question, text: 'Надсилаю фото 🌸' }, 'M1200').parts).toEqual([{ text: 'Надсилаю фото 🌸' }, { attachment: 'url/m1' }, { text: question }]);
    expect(plan(createPlanner(), { ...REPLY, question, text: 'Є чорна. Показати?' }).parts).toHaveLength(1);
  });

  it('puts the question of the text after the photos (owner, 2026-12-28)', () => {
    const { parts } = plan(createPlanner(), { ...REPLY, question: '', text: 'Ось вона 🖤 Як Вам?', photosArticle: 'M1200', photoNumbers: [1] });
    expect(parts).toEqual([{ text: 'Ось вона 🖤' }, { attachment: 'url/m1' }, { text: 'Як Вам?' }]);
  });

  it('asks her choice once, after the last photo', () => {
    const { parts } = plan(createPlanner(), { ...REPLY, text: 'Ось гарні варіанти 💗 Яка Вам ближче?', offers: [offer('M1200')] });

    expect(parts[0]).toEqual({ text: 'Ось гарні варіанти 💗' });
    expect(parts).toHaveLength(4);
  });

  it('does not say how many bags there are, as some may be dropped', () => {
    expect(plan(createPlanner(), { ...REPLY, text: 'Підібрала для Вас три варіанти 💗', offers: [offer('M1200')] }).parts[0]).toEqual({ text: 'Підібрала для Вас 🌸' });
  });

  it('does not open with «кілька» twice (2026-12-28)', () => {
    expect(plan(createPlanner(), { ...REPLY, text: 'Шоколадних у нас кілька гарних 🌸 Ось кілька варіантів на кожен день.', offers: [offer('M1200')] }).parts[0]).toEqual({ text: 'Підібрала для Вас 🌸' });
  });

  it('keeps the opening and drops only the sentence that counts the bags (2026-12-29)', () => {
    expect(plan(createPlanner(), { ...REPLY, text: 'Чудово, на свято підберу щось світле 🌸 Ось три варіанти — і клатчі, і кросбоді.', offers: [offer('M1200')] }).parts[0]).toEqual({ text: 'Чудово, на свято підберу щось світле 🌸' });
  });

  it('shows a bag for a party on the model', () => {
    expect(plan(createPlanner(), { ...REPLY, isFestive: true, offers: [offer('C1157H')] }).parts).toContainEqual({ attachment: 'url/c2' });
  });

  it('does not suggest a bag she has just seen while there is a new one', () => {
    const planner = createPlanner();
    plan(planner, { ...REPLY, offers: [offer('C1157H')] });

    expect(plan(planner, { ...REPLY, offers: [offer('C1157H'), offer('M1200')] }).parts.filter((part) => 'attachment' in part)).toEqual([{ attachment: 'url/m1' }]);
  });

  it('shows a full-price bag before a marked-down one, and none with flaws to a client who wants none (2026-12-30)', () => {
    const marked: Product = { ...PRODUCTS[1], key: 'F1', colours: [{ variant: 'F1 BLACK_УЦІНКА', available: 1, price: 2000, fullPrice: 2950 }], photoIds: ['f1'] };
    const knowledge = { findProduct: (key: string) => [...PRODUCTS, marked].find((product) => product.key === key) ?? null, photoUrl: (id: string) => `url/${id}` };
    const photosFor = (markdown: JuniorReply['markdown']) =>
      plan(new JuniorReplyPlannerService(knowledge as unknown as ShopKnowledgeService), { ...REPLY, markdown, offers: [offer('F1'), offer('M1200')] }).parts.flatMap((part) => ('attachment' in part ? [part.attachment] : []));

    expect(photosFor('last')).toEqual(['url/m1', 'url/f1']);
    expect(photosFor('none')).toEqual(['url/m1']);
    expect(photosFor('any')).toEqual(['url/f1', 'url/m1']);
  });

  it('sends no shopper called a backpack and no model twice (owner, 2026-12-30)', () => {
    const colours = [{ variant: 'S1 BLACK', available: 1 }, { variant: 'S1 COFFEE', available: 1 }];
    const tags = [{ colour: 'BLACK', view: 'front' }, { colour: 'COFFEE', view: 'front' }];
    const shopper: Product = { ...PRODUCTS[1], key: 'S1', names: ['BALINA шоппер шкіра'], colours, photoIds: ['s1', 's2'], photoTags: tags };
    const backpack: Product = { ...shopper, key: 'R1', names: ['BALINA рюкзак шкіра'], photoIds: ['r1', 'r2'] };
    const planned = planOffers({
      offers: [{ text: 'Шкіряний рюкзак', article: 'S1', colour: 'BLACK' }, { text: 'Рюкзак з клапаном', article: 'R1', colour: 'BLACK' }, { text: 'Рюкзак з клапаном', article: 'R1', colour: 'COFFEE' }],
      kind: 'backpack',
      findProduct: (key) => [shopper, backpack].find((product) => product.key === key) ?? null,
      isSent: () => false,
    });

    expect(planned.map((offer) => `${offer.product.key} ${offer.photoNumber}`)).toEqual(['R1 1']);
  });
});
