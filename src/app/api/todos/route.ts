import { privateJson, requireTeamViewer } from "@/lib/auth";
import { sql } from "@/lib/db";

export async function GET(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const todos = await sql(
    `select t.*, m.name as owner_name
     from todos t left join team_members m on m.id = t.owner_id
     order by t.completed asc, t.due_date asc, t.created_at desc`,
  );
  const completed = todos.filter((t) => Boolean(t.completed)).length;
  const completionRate =
    todos.length > 0 ? Math.round((completed / todos.length) * 100) : 100;

  return privateJson({ todos, completionRate });
}

export async function POST(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const body = (await request.json()) as {
    title?: string;
    owner_id?: number | null;
    due_date?: string;
    source_issue_id?: number | null;
    l10_meeting_id?: number | null;
  };
  if (!body.title?.trim()) {
    return privateJson({ error: "To-Do title is required" }, 400);
  }
  const due =
    body.due_date ||
    new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);
  const rows = await sql(
    `insert into todos (title, owner_id, due_date, source_issue_id, l10_meeting_id)
     values ($1, $2, $3, $4, $5) returning *`,
    [
      body.title.trim(),
      body.owner_id ?? null,
      due,
      body.source_issue_id ?? null,
      body.l10_meeting_id ?? null,
    ],
  );
  return privateJson({ todo: rows[0] }, 201);
}

export async function PATCH(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const body = (await request.json()) as {
    id?: number;
    title?: string;
    owner_id?: number | null;
    due_date?: string;
    completed?: boolean;
  };
  if (!body.id) return privateJson({ error: "To-Do id is required" }, 400);

  const rows = await sql(
    `update todos set
       title = coalesce($2, title),
       owner_id = case when $3::boolean then $4 else owner_id end,
       due_date = coalesce($5, due_date),
       completed = coalesce($6, completed),
       completed_at = case when $6 = true then now() when $6 = false then null else completed_at end
     where id = $1 returning *`,
    [
      body.id,
      body.title?.trim() ?? null,
      "owner_id" in body,
      body.owner_id ?? null,
      body.due_date ?? null,
      body.completed ?? null,
    ],
  );
  return privateJson({ todo: rows[0] ?? null });
}

export async function DELETE(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!id) return privateJson({ error: "id is required" }, 400);
  await sql(`delete from todos where id = $1`, [id]);
  return privateJson({ deleted: true });
}
