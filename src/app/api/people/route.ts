import { privateJson, requireTeamViewer } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getCurrentQuarter } from "@/lib/seed";

export async function GET(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const quarter =
    new URL(request.url).searchParams.get("quarter") || getCurrentQuarter();

  const [vtoRows, members, reviews] = await Promise.all([
    sql<{ core_values: Array<{ name: string; description: string }> }>(
      `select core_values from vto where id = 1`,
    ),
    sql(`select id, name, email, role_title from team_members order by id asc`),
    sql(
      `select * from people_reviews where quarter = $1`,
      [quarter],
    ),
  ]);

  const coreValues = (vtoRows[0]?.core_values ?? []).map((v) => v.name);
  return privateJson({ quarter, coreValues, members, reviews });
}

export async function PUT(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const body = (await request.json()) as {
    member_id?: number;
    quarter?: string;
    core_value_ratings?: Record<string, string>;
    gets_it?: boolean;
    wants_it?: boolean;
    capacity?: boolean;
    notes?: string;
  };
  if (!body.member_id) {
    return privateJson({ error: "member_id is required" }, 400);
  }
  const quarter = body.quarter || getCurrentQuarter();
  const rows = await sql(
    `insert into people_reviews (member_id, quarter, core_value_ratings, gets_it, wants_it, capacity, notes, updated_at)
     values ($1, $2, $3::jsonb, $4, $5, $6, $7, now())
     on conflict (member_id, quarter) do update set
       core_value_ratings = excluded.core_value_ratings,
       gets_it = excluded.gets_it,
       wants_it = excluded.wants_it,
       capacity = excluded.capacity,
       notes = excluded.notes,
       updated_at = now()
     returning *`,
    [
      body.member_id,
      quarter,
      JSON.stringify(body.core_value_ratings ?? {}),
      body.gets_it ?? true,
      body.wants_it ?? true,
      body.capacity ?? true,
      body.notes ?? "",
    ],
  );
  return privateJson({ review: rows[0] });
}
