import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

export type MetricsGroup = 'day' | 'week';
export type MetricsKind = 'reply_speed' | 'dialog_scores';

/** Kyiv calendar buckets; a week runs Tuesday to Monday, as in the touch statistics sheet. */
const BUCKET = {
  day: (column: string): string => `to_char((${column} at time zone 'UTC') at time zone 'Europe/Kyiv', 'YYYY-MM-DD')`,
  week: (column: string): string => `to_char(date_trunc('week', ((${column} at time zone 'UTC') at time zone 'Europe/Kyiv') - interval '1 day') + interval '1 day', 'YYYY-MM-DD')`,
};

/**
 * Manager quality from this server's own database (owner, 2026-12-15, director's dashboards): reply speed per manager and
 * dialog scores per manager, by day or by week. Manager names only — no client, no chat text.
 */
@Injectable()
export class ManagerMetricsService {
  constructor(private readonly db: DataSource) {}

  async read(params: { kind: MetricsKind; from: string; to: string; group: MetricsGroup }): Promise<unknown[]> {
    const { kind, from, to, group } = params;
    if (kind === 'reply_speed') {
      const bucket = BUCKET[group]('"clientMessageAt"');
      return this.db.query(
        `select ${bucket} as period, "managerName" as manager, source, count(*)::int as replies,
                round(percentile_cont(0.5) within group (order by minutes)::numeric, 1)::float as median_minutes,
                round(avg(minutes)::numeric, 1)::float as avg_minutes
           from reply_times where "clientMessageAt" >= $1::date and "clientMessageAt" < ($2::date + 1)
          group by 1, 2, 3 order by 1, 2, 3`,
        [from, to],
      );
    }
    const bucket = BUCKET[group]('"recordedAt"');
    return this.db.query(
      `select ${bucket} as period, manager, source, count(*)::int as dialogs, round(avg(score)::numeric, 2)::float as avg_score,
              count(*) filter (where score <= 3)::int as weak_dialogs
         from evaluation_history, unnest("managerNames") as manager
        where "recordedAt" >= $1::date and "recordedAt" < ($2::date + 1)
        group by 1, 2, 3 order by 1, 2, 3`,
      [from, to],
    );
  }

  /** One row per manager for a period: replies and median answer time, dialogs scored and their average (the dashboard's table). */
  async summary(params: { from: string; to: string }): Promise<Array<{ manager: string; replies: number; median_minutes: number | null; dialogs: number; avg_score: number | null; weak_dialogs: number }>> {
    return this.db.query(
      `with speed as (
         select "managerName" as manager, count(*)::int as replies, round(percentile_cont(0.5) within group (order by minutes)::numeric, 1)::float as median_minutes
           from reply_times where "clientMessageAt" >= $1::date and "clientMessageAt" < ($2::date + 1) group by 1),
       scores as (
         select manager, count(*)::int as dialogs, round(avg(score)::numeric, 2)::float as avg_score, count(*) filter (where score <= 3)::int as weak_dialogs
           from evaluation_history, unnest("managerNames") as manager
          where "recordedAt" >= $1::date and "recordedAt" < ($2::date + 1) and source = 'product_selection' group by 1)
       select coalesce(speed.manager, scores.manager) as manager, coalesce(replies, 0) as replies, median_minutes,
              coalesce(dialogs, 0) as dialogs, avg_score, coalesce(weak_dialogs, 0) as weak_dialogs
         from speed full join scores on speed.manager = scores.manager
        order by replies desc nulls last`,
      [params.from, params.to],
    );
  }
}
