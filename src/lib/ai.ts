import { sql } from "./db";
import { getCurrentQuarter, getRecentWeekStarts } from "./seed";

export interface ExtractedItem {
  type: "issue" | "todo" | "headline" | "rock_update";
  title: string;
  owner?: string;
  scope?: "short_term" | "long_term";
  notes?: string;
}

async function callLlm(
  systemPrompt: string,
  userPrompt: string,
): Promise<{ text: string; provider: "anthropic" | "openai" } | null> {
  const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (anthropicKey) {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": anthropicKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 1800,
        system: systemPrompt,
        messages: [{ role: "user", content: userPrompt }],
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        content?: Array<{ type: string; text?: string }>;
      };
      const text =
        data.content?.find((c) => c.type === "text")?.text?.trim() ?? "";
      if (text) return { text, provider: "anthropic" };
    }
  }

  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  if (openaiKey) {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        authorization: `Bearer ${openaiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content?.trim() ?? "";
      if (text) return { text, provider: "openai" };
    }
  }

  return null;
}

export async function extractSignalsFromText(
  source: string,
  title: string,
  rawContent: string,
): Promise<ExtractedItem[]> {
  const llm = await callLlm(
    `You are an EOS (Entrepreneurial Operating System) assistant. Extract actionable EOS items from meeting notes, Slack threads, or emails.
Return ONLY valid JSON array of objects with fields:
- type: "issue" | "todo" | "headline" | "rock_update"
- title: concise summary (<= 110 chars)
- owner: optional person name if mentioned
- scope: "short_term" | "long_term" (for issues)
- notes: optional context`,
    `Source: ${source}\nTitle: ${title}\nContent:\n${rawContent.slice(0, 6000)}`,
  );

  if (llm) {
    try {
      const jsonMatch = llm.text.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]) as ExtractedItem[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // fall through to heuristic extractor
    }
  }

  // Deterministic EOS heuristic extractor
  const items: ExtractedItem[] = [];
  const sentences = rawContent
    .split(/[\n.!?]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 15);

  for (const s of sentences.slice(0, 12)) {
    const low = s.toLowerCase();
    if (
      low.includes("action:") ||
      low.includes("todo") ||
      low.includes("to-do") ||
      low.includes("will ") ||
      low.includes("by friday") ||
      low.includes("follow up")
    ) {
      items.push({ type: "todo", title: s.slice(0, 110) });
    } else if (
      low.includes("blocker") ||
      low.includes("issue") ||
      low.includes("drop") ||
      low.includes("risk") ||
      low.includes("problem") ||
      low.includes("stuck") ||
      low.includes("friction")
    ) {
      items.push({
        type: "issue",
        title: s.slice(0, 110),
        scope: low.includes("long term") || low.includes("next year") ? "long_term" : "short_term",
      });
    } else if (
      low.includes("win") ||
      low.includes("closed") ||
      low.includes("upgraded") ||
      low.includes("launched") ||
      low.includes("hired") ||
      low.includes("customer")
    ) {
      items.push({ type: "headline", title: s.slice(0, 110) });
    }
  }

  if (items.length === 0) {
    items.push({
      type: "issue",
      title: `Review ${source} note: ${title}`.slice(0, 110),
      scope: "short_term",
    });
  }
  return items.slice(0, 6);
}

export async function generateL10PrepBrief(createdBy: string): Promise<{
  id: number;
  week_start: string;
  brief_markdown: string;
  highlights: Record<string, unknown>;
  suggested_issues: Array<{ title: string; reason: string }>;
  ai_provider: string;
}> {
  const quarter = getCurrentQuarter();
  const weeks = getRecentWeekStarts(4);
  const currentWeek = weeks[weeks.length - 1];

  const [rocks, metrics, entries, openIssues, openTodos, recentSignals] =
    await Promise.all([
      sql<{ id: number; title: string; status: string; owner_name: string | null }>(
        `select r.id, r.title, r.status, m.name as owner_name
         from rocks r left join team_members m on m.id = r.owner_id
         where r.quarter = $1 order by r.is_company_rock desc, r.id asc`,
        [quarter],
      ),
      sql<{ id: number; name: string; goal_operator: string; goal_value: number; unit: string; owner_name: string | null }>(
        `select sm.id, sm.name, sm.goal_operator, sm.goal_value, sm.unit, m.name as owner_name
         from scorecard_metrics sm left join team_members m on m.id = sm.owner_id
         where sm.archived = false order by sm.sort_order asc, sm.id asc`,
      ),
      sql<{ metric_id: number; week_start: string; value: number }>(
        `select metric_id, week_start, value from scorecard_entries
         where week_start >= $1 order by week_start asc`,
        [weeks[0]],
      ),
      sql<{ id: number; title: string; priority_rank: number; source: string }>(
        `select id, title, priority_rank, source from issues
         where status = 'open' and scope = 'short_term'
         order by priority_rank asc, created_at desc limit 10`,
      ),
      sql<{ id: number; title: string; due_date: string; completed: boolean; owner_name: string | null }>(
        `select t.id, t.title, t.due_date, t.completed, m.name as owner_name
         from todos t left join team_members m on m.id = t.owner_id
         order by t.completed asc, t.due_date asc limit 20`,
      ),
      sql<{ id: number; source: string; title: string; extracted_items: ExtractedItem[] }>(
        `select id, source, title, extracted_items from ingested_signals
         where status = 'pending' order by occurred_at desc limit 8`,
      ),
    ]);

  const offTrackRocks = rocks.filter((r) => r.status === "off_track");
  const missedMetrics: Array<{ name: string; latest: number; goal: string; owner: string }> = [];
  for (const m of metrics) {
    const mEntries = entries.filter((e) => e.metric_id === m.id);
    const latest = mEntries[mEntries.length - 1];
    if (!latest) continue;
    const hit =
      m.goal_operator === ">="
        ? latest.value >= m.goal_value
        : m.goal_operator === "<="
          ? latest.value <= m.goal_value
          : latest.value === m.goal_value;
    if (!hit) {
      missedMetrics.push({
        name: m.name,
        latest: latest.value,
        goal: `${m.goal_operator} ${m.goal_value} ${m.unit}`.trim(),
        owner: m.owner_name ?? "Unassigned",
      });
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  const overdueTodos = openTodos.filter(
    (t) => !t.completed && t.due_date && t.due_date < today,
  );
  const completedCount = openTodos.filter((t) => t.completed).length;
  const todoRate =
    openTodos.length > 0 ? Math.round((completedCount / openTodos.length) * 100) : 100;

  const suggestedIssues: Array<{ title: string; reason: string }> = [
    ...missedMetrics.map((m) => ({
      title: `Scorecard miss: ${m.name} (${m.latest} vs ${m.goal})`,
      reason: `Owned by ${m.owner} — missed weekly target`,
    })),
    ...offTrackRocks.map((r) => ({
      title: `Off-Track Rock: ${r.title}`,
      reason: `Owned by ${r.owner_name ?? "Unassigned"} — needs IDS unblock`,
    })),
    ...openIssues.slice(0, 3).map((i) => ({
      title: i.title,
      reason: `Existing priority #${i.priority_rank} Short-Term Issue (${i.source})`,
    })),
  ].slice(0, 5);

  const signalHeadlines = recentSignals
    .flatMap((s) =>
      (s.extracted_items ?? [])
        .filter((item) => item.type === "headline")
        .map((item) => `[${s.source}] ${item.title}`),
    )
    .slice(0, 5);

  const highlights = {
    quarter,
    totalRocks: rocks.length,
    offTrackRocksCount: offTrackRocks.length,
    missedMetricsCount: missedMetrics.length,
    todoCompletionRate: todoRate,
    overdueTodosCount: overdueTodos.length,
    pendingSignalsCount: recentSignals.length,
    headlines: signalHeadlines,
  };

  const contextPayload = JSON.stringify(
    {
      quarter,
      offTrackRocks,
      missedMetrics,
      todoRate,
      overdueTodos,
      openIssues: openIssues.slice(0, 6),
      recentSignals: recentSignals.map((s) => ({
        source: s.source,
        title: s.title,
        extracted: s.extracted_items,
      })),
    },
    null,
    2,
  );

  const llm = await callLlm(
    `You are an expert EOS Integrator preparing the weekly Level 10 (L10) Meeting Brief.
Write a crisp, executive markdown brief with sections:
1. Executive Pulse (2-3 sentences)
2. Scorecard & Rock Exceptions (bullets)
3. Suggested Headlines (from Granola, Slack, Email)
4. Recommended Top-3 IDS Order (with why)
5. Pre-Meeting Reminders`,
    `Generate this week's L10 Prep Brief from our live EOS data:\n${contextPayload}`,
  );

  const fallbackMarkdown = [
    `## Weekly L10 Executive Brief (${currentWeek})`,
    ``,
    `### 1. Executive Pulse`,
    `- **Rocks (${quarter})**: ${rocks.length - offTrackRocks.length}/${rocks.length} on track or done (${offTrackRocks.length} off-track).`,
    `- **Scorecard**: ${metrics.length - missedMetrics.length}/${metrics.length} measurables hit goal this week.`,
    `- **To-Do Completion**: ${todoRate}% (${overdueTodos.length} overdue).`,
    `- **Incoming Signals**: ${recentSignals.length} pending item(s) from Granola, Slack, and Email ready for review.`,
    ``,
    `### 2. Scorecard & Rock Exceptions`,
    ...(missedMetrics.length > 0
      ? missedMetrics.map((m) => `- **Scorecard Miss**: ${m.name} came in at **${m.latest}** (goal ${m.goal}) — *${m.owner}*`)
      : ["- All Scorecard measurables hit target this week."]),
    ...(offTrackRocks.length > 0
      ? offTrackRocks.map((r) => `- **Off-Track Rock**: ${r.title} — *${r.owner_name ?? "Unassigned"}*`)
      : ["- No off-track Rocks."]),
    ``,
    `### 3. Suggested Headlines (from Calls, Slack & Email)`,
    ...(signalHeadlines.length > 0
      ? signalHeadlines.map((h) => `- ${h}`)
      : ["- No pending headlines from ingested signals yet."]),
    ``,
    `### 4. Recommended Top-3 IDS Order`,
    ...(suggestedIssues.slice(0, 3).length > 0
      ? suggestedIssues.slice(0, 3).map((i, idx) => `${idx + 1}. **${i.title}** — ${i.reason}`)
      : ["1. Review open Short-Term Issues list together."]),
  ].join("\n");

  const briefMarkdown = llm?.text ?? fallbackMarkdown;
  const provider = llm?.provider ?? "heuristic";

  const saved = await sql<{
    id: number;
    week_start: string;
    brief_markdown: string;
    highlights: Record<string, unknown>;
    suggested_issues: Array<{ title: string; reason: string }>;
    ai_provider: string;
  }>(
    `insert into l10_prep_briefs (week_start, brief_markdown, highlights, suggested_issues, ai_provider, created_by)
     values ($1, $2, $3::jsonb, $4::jsonb, $5, $6)
     returning id, week_start, brief_markdown, highlights, suggested_issues, ai_provider`,
    [
      currentWeek,
      briefMarkdown,
      JSON.stringify(highlights),
      JSON.stringify(suggestedIssues),
      provider,
      createdBy,
    ],
  );

  return saved[0];
}

export async function runEosCoach(
  question: string,
  userName: string,
): Promise<{ reply: string; provider: string }> {
  const quarter = getCurrentQuarter();
  const [vtoRows, rocks, issues, todos, checkups] = await Promise.all([
    sql(`select company_name, core_values, core_focus_purpose, ten_year_target, one_year_plan from vto where id = 1`),
    sql<{ title: string; status: string; quarter: string }>(`select title, status, quarter from rocks where quarter = $1`, [quarter]),
    sql<{ title: string; scope: string; priority_rank: number }>(`select title, scope, priority_rank from issues where status = 'open' order by priority_rank asc limit 10`),
    sql<{ title: string; completed: boolean; due_date: string }>(`select title, completed, due_date from todos order by created_at desc limit 15`),
    sql<{ taken_at: string; total_score: number; component_scores: Record<string, number> }>(`select taken_at, total_score, component_scores from org_checkups order by taken_at desc limit 2`),
  ]);

  const snapshot = JSON.stringify(
    {
      quarter,
      vto: vtoRows[0] ?? null,
      rocks,
      openIssues: issues,
      recentTodos: todos,
      latestCheckup: checkups[0] ?? null,
    },
    null,
    2,
  );

  const llm = await callLlm(
    `You are an EOS Implementer & AI Chief Operating Officer inspired by bradfeld/ceos.
Answer concisely, practically, and grounded strictly in the team's live EOS data below.
Use EOS terminology (V/TO, Rocks, Scorecard, IDS, L10, GWC, FBA) naturally.`,
    `Team member: ${userName}\nLive EOS Snapshot:\n${snapshot}\n\nQuestion: ${question}`,
  );

  if (llm) {
    return { reply: llm.text, provider: llm.provider };
  }

  const offTrack = rocks.filter((r) => r.status === "off_track");
  const openCount = issues.length;
  const latestScore = checkups[0]?.total_score;
  const reply = [
    `**EOS Coach (Live Data Summary — bind \`ANTHROPIC_API_KEY\` or \`OPENAI_API_KEY\` for full LLM coaching)**`,
    ``,
    `Based on your live **${quarter}** EOS workspace:`,
    `- **Rocks**: ${rocks.length} active (${offTrack.length} off-track${offTrack.length ? `: ${offTrack.map((r) => r.title).join("; ")}` : ""}).`,
    `- **Open Issues**: ${openCount} open${issues[0] ? ` — top priority is **"${issues[0].title}"**` : ""}.`,
    `- **To-Dos**: ${todos.filter((t) => !t.completed).length} open / ${todos.filter((t) => t.completed).length} completed.`,
    latestScore !== undefined
      ? `- **Latest Organizational Checkup**: **${latestScore}/100**.`
      : `- **Organizational Checkup**: Not taken yet — run one in the Checkup tab to benchmark your Six Key Components.`,
    ``,
    `**Recommended next step for "${question.slice(0, 80)}"**:`,
    offTrack.length > 0
      ? `Drop "${offTrack[0].title}" to the top of your Short-Term Issues list and IDS the root cause in this week's L10.`
      : `Keep your weekly Scorecard updated and use **AI L10 Prep** before your next Level 10 meeting to surface anomalies automatically.`,
  ].join("\n");

  return { reply, provider: "heuristic" };
}
