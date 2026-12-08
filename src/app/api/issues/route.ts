import { privateJson, requireTeamViewer } from "@/lib/auth";
import { sql } from "@/lib/db";

export async function GET(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const url = new URL(request.url);
  const scope = url.searchParams.get("scope");
  const status = url.searchParams.get("status");

  const issues = await sql(
    `select i.*, m.name as owner_name
     from issues i left join team_members m on m.id = i.owner_id
     where ($1::text is null or i.scope = $1)
       and ($2::text is null or i.status = $2)
     order by case when i.status = 'open' then 0 else 1 end, i.priority_rank asc, i.created_at desc`,
    [scope, status],
  );
  return privateJson({ issues });
}

export async function POST(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const body = (await request.json()) as {
    title?: string;
    description?: string;
    scope?: "short_term" | "long_term";
    priority_rank?: number;
    owner_id?: number | null;
    source?: string;
  };
  if (!body.title?.trim()) {
    return privateJson({ error: "Issue title is required" }, 400);
  }
  const rows = await sql(
    `insert into issues (title, description, scope, priority_rank, owner_id, source)
     values ($1, $2, $3, $4, $5, $6) returning *`,
    [
      body.title.trim(),
      body.description ?? "",
      body.scope || "short_term",
      Number(body.priority_rank ?? 99),
      body.owner_id ?? null,
      body.source || "manual",
    ],
  );
  return privateJson({ issue: rows[0] }, 201);
}

export async function PATCH(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const body = (await request.json()) as {
    id?: number;
    title?: string;
    description?: string;
    scope?: string;
    priority_rank?: number;
    owner_id?: number | null;
    status?: "open" | "solved";
    resolution_notes?: string;
    createTodo?: { title: string; owner_id?: number | null; due_date?: string };
  };
  if (!body.id) return privateJson({ error: "Issue id is required" }, 400);

  const rows = await sql(
    `update issues set
       title = coalesce($2, title),
       description = coalesce($3, description),
       scope = coalesce($4, scope),
       priority_rank = coalesce($5, priority_rank),
       owner_id = case when $6::boolean then $7 else owner_id end,
       status = coalesce($8, status),
       resolution_notes = coalesce($9, resolution_notes),
       solved_at = case when $8 = 'solved' then now() when $8 = 'open' then null else solved_at end
     where id = $1 returning *`,
    [
      body.id,
      body.title?.trim() ?? null,
      body.description ?? null,
      body.scope ?? null,
      body.priority_rank ?? null,
      "owner_id" in body,
      body.owner_id ?? null,
      body.status ?? null,
      body.resolution_notes ?? null,
    ],
  );

  let todo = null;
  if (body.createTodo?.title?.trim()) {
    const due =
      body.createTodo.due_date ||
      new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);
    const tRows = await sql(
      `insert into todos (title, owner_id, due_date, source_issue_id)
       values ($1, $2, $3, $4) returning *`,
      [
        body.createTodo.title.trim(),
        body.createTodo.owner_id ?? null,
        due,
        body.id,
      ],
    );
    todo = tRows[0] ?? null;
  }

  return privateJson({ issue: rows[0] ?? null, todo });
}

export async function DELETE(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!id) return privateJson({ error: "id is required" }, 400);
  await sql(`delete from issues where id = $1`, [id]);
  return privateJson({ deleted: true });
}
