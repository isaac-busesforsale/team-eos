import { privateJson, requireTeamViewer } from "@/lib/auth";
import { sql } from "@/lib/db";

export async function GET(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const processes = await sql(
    `select p.*, m.name as owner_name
     from core_processes p left join team_members m on m.id = p.owner_id
     order by p.id asc`,
  );
  return privateJson({ processes });
}

export async function POST(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const body = (await request.json()) as {
    name?: string;
    owner_id?: number | null;
    description?: string;
    steps?: string[];
    fba_score?: number;
    notion_url?: string;
  };
  if (!body.name?.trim()) {
    return privateJson({ error: "Process name is required" }, 400);
  }
  const rows = await sql(
    `insert into core_processes (name, owner_id, description, steps, fba_score, notion_url, last_audited_at)
     values ($1, $2, $3, $4::jsonb, $5, $6, now()) returning *`,
    [
      body.name.trim(),
      body.owner_id ?? null,
      body.description ?? "",
      JSON.stringify(body.steps ?? []),
      Math.max(0, Math.min(100, Number(body.fba_score ?? 80))),
      body.notion_url ?? "",
    ],
  );
  return privateJson({ process: rows[0] }, 201);
}

export async function PATCH(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const body = (await request.json()) as {
    id?: number;
    name?: string;
    owner_id?: number | null;
    description?: string;
    steps?: string[];
    fba_score?: number;
    notion_url?: string;
  };
  if (!body.id) return privateJson({ error: "Process id is required" }, 400);

  const rows = await sql(
    `update core_processes set
       name = coalesce($2, name),
       owner_id = case when $3::boolean then $4 else owner_id end,
       description = coalesce($5, description),
       steps = coalesce($6::jsonb, steps),
       fba_score = coalesce($7, fba_score),
       notion_url = coalesce($8, notion_url),
       last_audited_at = now()
     where id = $1 returning *`,
    [
      body.id,
      body.name?.trim() ?? null,
      "owner_id" in body,
      body.owner_id ?? null,
      body.description ?? null,
      body.steps ? JSON.stringify(body.steps) : null,
      body.fba_score !== undefined
        ? Math.max(0, Math.min(100, Number(body.fba_score)))
        : null,
      body.notion_url ?? null,
    ],
  );
  return privateJson({ process: rows[0] ?? null });
}

export async function DELETE(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!id) return privateJson({ error: "id is required" }, 400);
  await sql(`delete from core_processes where id = $1`, [id]);
  return privateJson({ deleted: true });
}
