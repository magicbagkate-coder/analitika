import type { JuniorReply } from '../claude/junior-reply-shared';
import type { Product } from './shop-data.types';

import { confirmCandidate } from './confirm-candidate';

const candidate = (view: string): Product => ({ key: 'Y9091', title: '', names: [], price: 2800, size: null, colours: [{ variant: 'Y9091 BLACK', available: 1 }, { variant: 'Y9091 L.GREY', available: 1 }], photoIds: ['a', 'b'], photoTags: [{ colour: 'L.GREY', view }, null] });
const REPLY: JuniorReply = { text: 'Так, ця модель є в інших кольорах 🌸 Який Вам до душі?', modelKey: 'Y9091', photosArticle: 'Y9091', photoNumbers: [32, 27], sendOrderForm: false, handoff: 'none', handoffReason: '' };

describe('confirmCandidate', () => {
  it('shows one photo and asks instead of telling facts about a bag nobody is sure of (2026-12-28)', () => {
    expect(confirmCandidate({ reply: REPLY, candidate: candidate('front') })).toMatchObject({ text: 'Ця модель? 🌸', modelKey: 'Y9091', photoNumbers: [1], handoff: 'none' });
  });

  it('leaves the bag to a manager when there is no photo to show', () => {
    expect(confirmCandidate({ reply: REPLY, candidate: candidate('other') })).toMatchObject({ photoNumbers: [], modelKey: '', handoff: 'manager' });
  });
});
