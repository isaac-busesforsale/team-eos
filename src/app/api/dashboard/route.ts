import { privateJson, requireTeamViewer } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getCurrentQuarter, getRecentWeekStarts } from "@/lib/seed";

export async function GET(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const quarter = getCurrentQuarter();
  const weeks = getRecentWeekStarts(13);
  const latestWeek = weeks[weeks.length - 1];

  const [
    vtoRows,
    rocks,
    metrics,
    latestEntries,
    openIssues,
    todos,
    checkups,
    meetings,
    pendingSignals,
    latestBrief,
    processes,
  ] = await Promise.all([
    sql<{ company_name: string; ten_year_target: string; core_focus_purpose: string }>(
      `select company_name, ten_year_target, core_focus_purpose from vto where id = 1`,
    ),
    sql<{ id: number; title: string; status: string; is_company_rock: boolean; owner_name: string | null }>(
      `select r.id, r.title, r.status, r.is_company_rock, m.name as owner_name
       from rocks r left join team_members m on m.id = r.owner_id
       where r.quarter = $1 order by r.is_company_rock desc, r.id asc`,
      [quarter],
    ),
    sql<{ id: number; name: string; goal_operator: string; goal_value: number; unit: string }>(
      `select id, name, goal_operator, goal_value, unit from scorecard_metrics where archived = false`,
    ),
    sql<{ metric_id: number; value: number }>(
      `select metric_id, value from scorecard_entries where week_start = $1`,
      [latestWeek],
    ),
    sql<{ id: number; title: string; scope: string; priority_rank: number }>(
      `select id, title, scope, priority_rank from issues where status = 'open' order by priority_rank asc, id asc`,
    ),
    sql<{ id: number; completed: boolean; due_date: string }>(
      `select id, completed, due_date from todos`,
    ),
    sql<{ taken_at: string; total_score: number; component_scores: Record<string, number> }>(
      `select taken_at, total_score, component_scores from org_checkups order by taken_at desc limit 1`,
    ),
    sql<{ id: number; meeting_date: string; avg_rating: number | null; status: string }>(
      `select id, meeting_date, avg_rating, status from l10_meetings order by meeting_date desc limit 1`,
    ),
    sql<{ count: string }>(
      `select count(*)::text as count from ingested_signals where status = 'pending'`,
    ),
    sql<{ id: number; week_start: string; created_at: string; ai_provider: string }>(
      `select id, week_start, created_at, ai_provider from l10_prep_briefs order by created_at desc limit 1`,
    ),
    sql<{ fba_score: number }>(`select fba_score from core_processes`),
  ]);

  const entryMap = new Map(latestEntries.map((e) => [e.metric_id, e.value]));
  let scorecardHits = 0;
  let scorecardLogged = 0;
  for (const m of metrics) {
    const val = entryMap.get(m.id);
    if (val === undefined) continue;
    scorecardLogged++;
    const hit =
      m.goal_operator === ">="
        ? val >= m.goal_value
        : m.goal_operator === "<="
          ? val <= m.goal_value
          : val === m.goal_value;
    if (hit) scorecardHits++;
  }

  const rocksOnTrackOrDone = rocks.filter(
    (r) => r.status === "on_track" || r.status === "done",
  ).length;
  const completedTodos = todos.filter((t) => t.completed).length;
  const avgFba =
    processes.length > 0
      ? Math.round(
          processes.reduce((acc, p) => acc + p.fba_score, 0) / processes.length,
        )
      : 0;

  return privateJson({
    quarter,
    latestWeek,
    isEmpty: rocks.length === 0 && metrics.length === 0 && vtoRows.length === 0,
    vto: vtoRows[0] ?? null,
    summary: {
      rocksTotal: rocks.length,
      rocksHealthy: rocksOnTrackOrDone,
      rocksOffTrack: rocks.filter((r) => r.status === "off_track").length,
      scorecardTotal: metrics.length,
      scorecardLogged,
      scorecardHits,
      scorecardHitRate:
        scorecardLogged > 0
          ? Math.round((scorecardHits / scorecardLogged) * 100)
          : 0,
      openShortTermIssues: openIssues.filter((i) => i.scope === "short_term")
        .length,
      openLongTermIssues: openIssues.filter((i) => i.scope === "long_term")
        .length,
      todosTotal: todos.length,
      todosCompleted: completedTodos,
      todoCompletionRate:
        todos.length > 0 ? Math.round((completedTodos / todos.length) * 100) : 0,
      latestCheckup: checkups[0] ?? null,
      latestMeeting: meetings[0] ?? null,
      pendingSignalsCount: Number(pendingSignals[0]?.count ?? 0),
      latestBrief: latestBrief[0] ?? null,
      avgFbaScore: avgFba,
    },
    offTrackRocks: rocks.filter((r) => r.status === "off_track"),
    topIssues: openIssues.filter((i) => i.scope === "short_term").slice(0, 5),
  });
}
