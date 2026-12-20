import { pickTouchPacing } from './touch-pacing';
import { DELAY_BETWEEN_REQUESTS_MS } from './touch.constants';

describe('pickTouchPacing', () => {
  it('goes three at a time with no pause behind a proxy limit', () => {
    expect(pickTouchPacing(true)).toEqual({ workers: 3, pauseMs: 0 });
  });

  it('stays one by one with the old pause straight from the server', () => {
    expect(pickTouchPacing(false)).toEqual({ workers: 1, pauseMs: DELAY_BETWEEN_REQUESTS_MS });
  });
});
