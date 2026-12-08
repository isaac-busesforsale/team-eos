import { privateJson, requireTeamViewer } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getRecentWeekStarts } from "@/lib/seed";

export async function GET(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const weeks = getRecentWeekStarts(13);
  const [metrics, entries] = await Promise.all([
    sql(
      `select sm.*, m.name as owner_name
       from scorecard_metrics sm
       left join team_members m on m.id = sm.owner_id
       where sm.archived = false
       order by sm.sort_order asc, sm.id asc`,
    ),
    sql(
      `select metric_id, week_start, value, notes
       from scorecard_entries
       where week_start >= $1`,
      [weeks[0]],
    ),
  ]);

  return privateJson({ weeks, metrics, entries });
}

export async function POST(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const body = (await request.json()) as {
    type?: "metric" | "entry";
    name?: string;
    owner_id?: number | null;
    goal_operator?: string;
    goal_value?: number;
    unit?: string;
    metric_id?: number;
    week_start?: string;
    value?: number;
    notes?: string;
  };

  if (body.type === "entry") {
    if (!body.metric_id || !body.week_start || body.value === undefined) {
      return privateJson({ error: "metric_id, week_start, and value required" }, 400);
    }
    const rows = await sql(
      `insert into scorecard_entries (metric_id, week_start, value, notes, updated_at)
       values ($1, $2, $3, $4, now())
       on conflict (metric_id, week_start) do update
         set value = excluded.value, notes = excluded.notes, updated_at = now()
       returning *`,
      [body.metric_id, body.week_start, Number(body.value), body.notes ?? ""],
    );
    return privateJson({ entry: rows[0] });
  }

  if (!body.name?.trim()) {
    return privateJson({ error: "Metric name is required" }, 400);
  }
  const rows = await sql(
    `insert into scorecard_metrics (name, owner_id, goal_operator, goal_value, unit)
     values ($1, $2, $3, $4, $5) returning *`,
    [
      body.name.trim(),
      body.owner_id ?? null,
      body.goal_operator || ">=",
      Number(body.goal_value ?? 0),
      body.unit ?? "",
    ],
  );
  return privateJson({ metric: rows[0] }, 201);
}

export async function DELETE(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!id) return privateJson({ error: "id is required" }, 400);
  await sql(`update scorecard_metrics set archived = true where id = $1`, [id]);
  return privateJson({ archived: true });
}
