import { buildMissingVideoRows } from './missing-video-rows';
import { MISSING_VIDEO_HEADER } from './touch-stats.constants';

const NOW = new Date('2026-12-14T10:00:00Z');
const day = (offset: number): Date => new Date(NOW.getTime() - offset * 24 * 60 * 60 * 1000);

describe('buildMissingVideoRows', () => {
  it('lists each article once with its touch count, most-needed first', () => {
    const touches = [
      { touchedAt: day(1), clientName: 'Іра', missingVideos: ['M9008'] },
      { touchedAt: day(2), clientName: 'Оля', missingVideos: ['M9008', 'X7777'] },
      { touchedAt: day(3), clientName: 'Іра', missingVideos: ['M9008'] },
    ];
    const rows = buildMissingVideoRows({ touches, folderFileNames: [], now: NOW });

    expect(rows[0]).toEqual(MISSING_VIDEO_HEADER);
    expect(rows.slice(1).map((row) => [row[0], row[1]])).toEqual([['M9008', 3], ['X7777', 1]]);
    expect(rows[1][3]).toBe('Іра, Оля');
  });

  it('drops an article once its video is in the folder', () => {
    const touches = [{ touchedAt: day(1), clientName: 'Іра', missingVideos: ['M9008', 'X7777'] }];
    const rows = buildMissingVideoRows({ touches, folderFileNames: ['M9008.mp4'], now: NOW });

    expect(rows.slice(1).map((row) => row[0])).toEqual(['X7777']);
  });

  it('ignores old touches and touches without missing videos', () => {
    const touches = [
      { touchedAt: day(30), clientName: 'Іра', missingVideos: ['M9008'] },
      { touchedAt: day(1), clientName: 'Оля', missingVideos: null },
      { touchedAt: day(1), clientName: 'Оля', missingVideos: [] },
    ];

    expect(buildMissingVideoRows({ touches, folderFileNames: [], now: NOW })).toEqual([MISSING_VIDEO_HEADER]);
  });
});
