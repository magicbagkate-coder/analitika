import { chartWindow, datesOf, monthWindows, ownerWeeks, yesterdayOf } from './periods';

describe('director periods', () => {
  it('compares the month so far with the same days of the month before, and the day with the day before', () => {
    expect(monthWindows('2026-12-21')).toEqual({ month: ['2026-12-01', '2026-12-21'], previous_month: ['2026-11-01', '2026-11-21'], day: ['2026-12-21', '2026-12-21'], previous_day: ['2026-12-20', '2026-12-20'] });
  });

  it('stops at the end of a shorter month before', () => {
    expect(monthWindows('2026-12-31').previous_month).toEqual(['2026-11-01', '2026-11-30']);
    expect(monthWindows('2027-03-30').previous_month).toEqual(['2027-02-01', '2027-02-28']);
  });

  it('on the 1st shows the whole month that has just ended', () => {
    const end = yesterdayOf(new Date('2027-01-01T08:00:00Z'));
    expect(monthWindows(end).month).toEqual(['2026-12-01', '2026-12-31']);
  });

  it('counts yesterday by Kyiv, not UTC', () => {
    expect(yesterdayOf(new Date('2026-12-21T22:30:00Z'))).toBe('2026-12-21');
  });

  it('counts weeks from Tuesday to Monday, the last one up to the given day', () => {
    expect(ownerWeeks('2026-12-21', 2)).toEqual([['2026-12-08', '2026-12-14'], ['2026-12-15', '2026-12-21']]);
    expect(ownerWeeks('2026-12-23', 2)).toEqual([['2026-12-15', '2026-12-21'], ['2026-12-22', '2026-12-23']]);
  });

  it('charts the month, but at least 14 days', () => {
    expect(chartWindow('2026-12-21')).toEqual(['2026-12-01', '2026-12-21']);
    expect(chartWindow('2026-12-03')).toEqual(['2026-11-20', '2026-12-03']);
    expect(datesOf(['2026-11-29', '2026-12-02'])).toEqual(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02']);
  });
});
