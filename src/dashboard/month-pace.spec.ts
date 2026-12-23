import { pacePoints, paceOf, rateOf } from './month-pace';
import { datesOf, monthWindows, type Window } from './periods';

const windows = monthWindows('2026-12-10');
// 100 a day in December, 50 a day in November.
const sumIn = (window: Window): number => datesOf(window).reduce((sum, date) => sum + (date >= '2026-12-01' ? 100 : 50), 0);

describe('month pace', () => {
  it('carries the daily average of the month so far to its last day and shows the whole month before', () => {
    expect(paceOf({ windows, sumIn })).toEqual({ so_far: 1000, same_days_before: 500, per_day: 100, forecast: 3100, previous_full: 1500 });
  });

  it('averages working days and weekends apart: nothing is sold on a weekend', () => {
    // 1–10 December 2026: 8 working days and one weekend; 21 days are left, 6 of them on weekends.
    const workdaysOnly = (window: Window): number => datesOf(window).filter((date) => ![0, 6].includes(new Date(date).getUTCDay())).length * 100;

    expect(paceOf({ windows, sumIn: workdaysOnly })).toMatchObject({ so_far: 800, per_day: 80, forecast: 2300 });
  });

  it('takes the only days it has while the month had no weekend yet', () => {
    expect(paceOf({ windows: monthWindows('2026-12-02'), sumIn }).forecast).toBe(3100);
  });

  it('keeps a share as it is now', () => {
    expect(rateOf({ windows, rateIn: (window) => (window[0] === '2026-12-01' ? 51.5 : 50) })).toEqual({ so_far: 51.5, same_days_before: 50, per_day: null, forecast: 51.5, previous_full: 50 });
  });

  it('draws the running totals: the forecast starts at the last finished day, November has 30 days', () => {
    const points = pacePoints({ windows, sumIn });

    expect(points).toHaveLength(31);
    expect(points[9]).toEqual({ day: 10, this_month: 1000, previous_month: 500, forecast: 1000 });
    expect(points[10]).toEqual({ day: 11, this_month: null, previous_month: 550, forecast: 1100 });
    expect(points[30]).toEqual({ day: 31, this_month: null, previous_month: null, forecast: 3100 });
  });

  it('equals the fact when the month is over', () => {
    expect(paceOf({ windows: monthWindows('2026-12-31'), sumIn }).forecast).toBe(3100);
  });
});
