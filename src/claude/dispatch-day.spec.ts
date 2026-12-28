import { describeDispatch, planDispatch } from './dispatch-day';

const sentenceAt = (utc: string): string => planDispatch(new Date(utc)).sentence;

describe('planDispatch', () => {
  it('sends the same day when paid before noon in Kyiv, otherwise the next day', () => {
    expect(sentenceAt('2026-12-28T09:59:00Z')).toBe('Якщо оплата буде підтверджена сьогодні до 12:00, відправимо сьогодні, а якщо пізніше — завтра, у вівторок 🌸');
    expect(sentenceAt('2026-12-28T10:00:00Z')).toBe('Після підтвердження оплати відправимо завтра, у вівторок 🌸');
  });

  it('never sends at the weekend', () => {
    expect(sentenceAt('2027-01-15T08:00:00Z')).toContain('пізніше — у понеділок');
    expect(sentenceAt('2027-01-15T12:00:00Z')).toBe('Після підтвердження оплати відправимо у понеділок 🌸');
    expect(sentenceAt('2027-01-16T07:00:00Z')).toBe('Після підтвердження оплати відправимо у понеділок 🌸');
    expect(sentenceAt('2027-01-17T07:00:00Z')).toBe('Після підтвердження оплати відправимо завтра, у понеділок 🌸');
  });

  it('skips 31 December and 1 January (owner, 2026-12-28)', () => {
    expect(sentenceAt('2026-12-30T08:00:00Z')).toContain('відправимо сьогодні, а якщо пізніше — у понеділок, 4 січня');
    expect(sentenceAt('2026-12-30T12:00:00Z')).toBe('Після підтвердження оплати відправимо у понеділок, 4 січня 🌸');
    expect(sentenceAt('2026-12-31T08:00:00Z')).toBe('Після підтвердження оплати відправимо у понеділок, 4 січня 🌸');
    expect(sentenceAt('2027-01-01T08:00:00Z')).toBe('Після підтвердження оплати відправимо у понеділок 🌸');
  });

  it('goes by the Kyiv day, not the server one', () => {
    expect(sentenceAt('2026-12-28T22:30:00Z')).toContain('пізніше — завтра, у середу');
  });

  it('is told to the model as a fact', () => {
    expect(describeDispatch(new Date('2026-12-28T12:00:00Z'))).toContain('відправимо завтра, у вівторок');
  });
});
