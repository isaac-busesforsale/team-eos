import { privateJson, requireTeamViewer } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getCurrentQuarter } from "@/lib/seed";

export async function GET(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const url = new URL(request.url);
  const quarter = url.searchParams.get("quarter") || getCurrentQuarter();

  const [rocks, quarters] = await Promise.all([
    sql(
      `select r.*, m.name as owner_name
       from rocks r left join team_members m on m.id = r.owner_id
       where ($1 = 'ALL' or r.quarter = $1)
       order by r.is_company_rock desc, r.id asc`,
      [quarter],
    ),
    sql<{ quarter: string }>(
      `select distinct quarter from rocks order by quarter desc`,
    ),
  ]);

  const quarterList = Array.from(
    new Set([getCurrentQuarter(), ...quarters.map((q) => q.quarter)]),
  );

  return privateJson({ rocks, quarter, quarters: quarterList });
}

export async function POST(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const body = (await request.json()) as {
    quarter?: string;
    title?: string;
    owner_id?: number | null;
    is_company_rock?: boolean;
    status?: string;
    measurable_outcome?: string;
    milestones?: Array<{ text: string; done: boolean }>;
    due_date?: string;
  };
  if (!body.title?.trim()) {
    return privateJson({ error: "Rock title is required" }, 400);
  }
  const rows = await sql(
    `insert into rocks (quarter, title, owner_id, is_company_rock, status, measurable_outcome, milestones, due_date)
     values ($1, $2, $3, $4, $5, $6, $7::jsonb, $8) returning *`,
    [
      body.quarter || getCurrentQuarter(),
      body.title.trim(),
      body.owner_id ?? null,
      body.is_company_rock ?? true,
      body.status || "on_track",
      body.measurable_outcome ?? "",
      JSON.stringify(body.milestones ?? []),
      body.due_date ?? "",
    ],
  );
  return privateJson({ rock: rows[0] }, 201);
}

export async function PATCH(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const body = (await request.json()) as {
    id?: number;
    title?: string;
    owner_id?: number | null;
    is_company_rock?: boolean;
    status?: string;
    measurable_outcome?: string;
    milestones?: Array<{ text: string; done: boolean }>;
    due_date?: string;
  };
  if (!body.id) return privateJson({ error: "Rock id is required" }, 400);

  const rows = await sql(
    `update rocks set
       title = coalesce($2, title),
       owner_id = case when $3::boolean then $4 else owner_id end,
       is_company_rock = coalesce($5, is_company_rock),
       status = coalesce($6, status),
       measurable_outcome = coalesce($7, measurable_outcome),
       milestones = coalesce($8::jsonb, milestones),
       due_date = coalesce($9, due_date)
     where id = $1 returning *`,
    [
      body.id,
      body.title?.trim() ?? null,
      "owner_id" in body,
      body.owner_id ?? null,
      body.is_company_rock ?? null,
      body.status ?? null,
      body.measurable_outcome ?? null,
      body.milestones ? JSON.stringify(body.milestones) : null,
      body.due_date ?? null,
    ],
  );
  return privateJson({ rock: rows[0] ?? null });
}

export async function DELETE(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!id) return privateJson({ error: "id is required" }, 400);
  await sql(`delete from rocks where id = $1`, [id]);
  return privateJson({ deleted: true });
}
