import { findMatchingFiles } from '../touch-articles/find-matching-files';
import { formatKyivDayMonth } from '../kyiv-time';
import { DAY_MS, MISSING_VIDEO_DAYS, MISSING_VIDEO_HEADER, MISSING_VIDEO_MAX_CLIENTS } from './touch-stats.constants';
import type { SheetCell } from './touch-stats-rows';

export type MissingVideoTouch = { touchedAt: Date; clientName: string; missingVideos: string[] | null };

type ArticleGroup = { article: string; touches: number; lastTouchAt: Date; clients: string[] };

function groupByArticle(touches: MissingVideoTouch[]): ArticleGroup[] {
  const groups = new Map<string, ArticleGroup>();
  for (const touch of touches) {
    for (const article of touch.missingVideos ?? []) {
      const group = groups.get(article) ?? { article, touches: 0, lastTouchAt: touch.touchedAt, clients: [] };
      group.touches += 1;
      if (touch.touchedAt > group.lastTouchAt) group.lastTouchAt = touch.touchedAt;
      if (!group.clients.includes(touch.clientName)) group.clients.push(touch.clientName);
      groups.set(article, group);
    }
  }
  return [...groups.values()];
}

/**
 * The owner's "add these videos" list (2026-12-14): articles that had no video when a touch of the last days went out,
 * and still have none in the folder now — an article she has added since drops off by itself. Most-needed first.
 */
export function buildMissingVideoRows(params: { touches: MissingVideoTouch[]; folderFileNames: string[]; now: Date }): SheetCell[][] {
  const since = params.now.getTime() - MISSING_VIDEO_DAYS * DAY_MS;
  const recent = params.touches.filter((touch) => touch.touchedAt.getTime() >= since);
  const stillMissing = groupByArticle(recent).filter((group) => findMatchingFiles(group.article, params.folderFileNames).length === 0);
  const sorted = stillMissing.sort((a, b) => b.touches - a.touches || b.lastTouchAt.getTime() - a.lastTouchAt.getTime());
  const rows = sorted.map((group): SheetCell[] => [group.article, group.touches, formatKyivDayMonth(group.lastTouchAt), group.clients.slice(0, MISSING_VIDEO_MAX_CLIENTS).join(', ')]);
  return [MISSING_VIDEO_HEADER, ...rows];
}
