import { privateJson, requireTeamViewer } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getRecentWeekStarts } from "@/lib/seed";

export async function GET(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const weeks = getRecentWeekStarts(13);

  const [rocks, metrics, entries, meetings, checkups, todos] = await Promise.all([
    sql<{ quarter: string; status: string }>(`select quarter, status from rocks`),
    sql<{ id: number; goal_operator: string; goal_value: number }>(
      `select id, goal_operator, goal_value from scorecard_metrics where archived = false`,
    ),
    sql<{ metric_id: number; week_start: string; value: number }>(
      `select metric_id, week_start, value from scorecard_entries where week_start >= $1`,
      [weeks[0]],
    ),
    sql<{ meeting_date: string; avg_rating: number | null }>(
      `select meeting_date, avg_rating from l10_meetings where avg_rating is not null order by meeting_date asc`,
    ),
    sql<{ taken_at: string; total_score: number; component_scores: Record<string, number> }>(
      `select taken_at, total_score, component_scores from org_checkups order by taken_at asc`,
    ),
    sql<{ completed: boolean }>(`select completed from todos`),
  ]);

  // Rocks by quarter
  const quarterMap = new Map<string, { total: number; done: number; onTrack: number }>();
  for (const r of rocks) {
    const cur = quarterMap.get(r.quarter) ?? { total: 0, done: 0, onTrack: 0 };
    cur.total++;
    if (r.status === "done") cur.done++;
    if (r.status === "on_track" || r.status === "done") cur.onTrack++;
    quarterMap.set(r.quarter, cur);
  }
  const rocksByQuarter = Array.from(quarterMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([quarter, v]) => ({
      quarter,
      total: v.total,
      healthyPct: v.total > 0 ? Math.round((v.onTrack / v.total) * 100) : 0,
      donePct: v.total > 0 ? Math.round((v.done / v.total) * 100) : 0,
    }));

  // 13-week scorecard hit rate
  const metricMap = new Map(metrics.map((m) => [m.id, m]));
  const scorecardTrend = weeks.map((wk) => {
    const wkEntries = entries.filter((e) => e.week_start === wk);
    let hits = 0;
    for (const e of wkEntries) {
      const m = metricMap.get(e.metric_id);
      if (!m) continue;
      const ok =
        m.goal_operator === ">="
          ? e.value >= m.goal_value
          : m.goal_operator === "<="
            ? e.value <= m.goal_value
            : e.value === m.goal_value;
      if (ok) hits++;
    }
    return {
      week: wk.slice(5),
      hitRate: wkEntries.length > 0 ? Math.round((hits / wkEntries.length) * 100) : 0,
      logged: wkEntries.length,
    };
  });

  const todoRate =
    todos.length > 0
      ? Math.round((todos.filter((t) => t.completed).length / todos.length) * 100)
      : 0;

  return privateJson({
    rocksByQuarter,
    scorecardTrend,
    l10Ratings: meetings.map((m) => ({
      date: m.meeting_date,
      rating: m.avg_rating,
    })),
    checkupHistory: checkups,
    todoRate,
  });
}
