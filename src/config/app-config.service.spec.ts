import { AppConfigService } from './app-config.service';

function build(env: { [key: string]: string }): AppConfigService {
  return new AppConfigService({ get: (key: string) => env[key] } as never);
}

describe('AppConfigService.getTouchTargetStatuses', () => {
  const env = { TOUCH_TARGET_STATUS: 'ТЕСТ КАТЯ,Вибір товару', TOUCH_REAL_STATUSES_UNTIL: '2026-12-04' };

  it('keeps every status up to the last day of the trial, Kyiv time', () => {
    // 23:30 Kyiv on 04.12 is still the trial's last day.
    expect(build(env).getTouchTargetStatuses(new Date('2026-12-04T21:30:00.000Z'))).toEqual(['ТЕСТ КАТЯ', 'Вибір товару']);
  });

  it('leaves only the test status once the trial is over', () => {
    // 00:30 Kyiv on 05.12.
    expect(build(env).getTouchTargetStatuses(new Date('2026-12-04T22:30:00.000Z'))).toEqual(['ТЕСТ КАТЯ']);
  });

  it('has no end without the setting', () => {
    expect(build({ TOUCH_TARGET_STATUS: 'Вибір товару' }).getTouchTargetStatuses(new Date('2027-01-01T10:00:00.000Z'))).toEqual(['Вибір товару']);
  });
});
