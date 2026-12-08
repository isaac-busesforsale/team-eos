import { privateJson, requireTeamViewer } from "@/lib/auth";
import { sql } from "@/lib/db";

export async function GET(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const seats = await sql(
    `select s.*, m.name as owner_name, m.email as owner_email
     from accountability_seats s
     left join team_members m on m.id = s.owner_id
     order by s.sort_order asc, s.id asc`,
  );
  return privateJson({ seats });
}

export async function POST(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const body = (await request.json()) as {
    title?: string;
    parent_seat_id?: number | null;
    owner_id?: number | null;
    roles?: string[];
  };
  if (!body.title?.trim()) {
    return privateJson({ error: "Seat title is required" }, 400);
  }
  const rows = await sql(
    `insert into accountability_seats (parent_seat_id, title, owner_id, roles)
     values ($1, $2, $3, $4::jsonb) returning *`,
    [
      body.parent_seat_id ?? null,
      body.title.trim(),
      body.owner_id ?? null,
      JSON.stringify(body.roles ?? []),
    ],
  );
  return privateJson({ seat: rows[0] }, 201);
}

export async function PATCH(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const body = (await request.json()) as {
    id?: number;
    title?: string;
    parent_seat_id?: number | null;
    owner_id?: number | null;
    roles?: string[];
  };
  if (!body.id) return privateJson({ error: "Seat id is required" }, 400);

  const rows = await sql(
    `update accountability_seats
     set title = coalesce($2, title),
         parent_seat_id = $3,
         owner_id = $4,
         roles = coalesce($5::jsonb, roles)
     where id = $1 returning *`,
    [
      body.id,
      body.title?.trim() ?? null,
      body.parent_seat_id ?? null,
      body.owner_id ?? null,
      body.roles ? JSON.stringify(body.roles) : null,
    ],
  );
  return privateJson({ seat: rows[0] ?? null });
}

export async function DELETE(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const url = new URL(request.url);
  const id = Number(url.searchParams.get("id"));
  if (!id) return privateJson({ error: "id is required" }, 400);
  await sql(`delete from accountability_seats where id = $1`, [id]);
  return privateJson({ deleted: true });
}
