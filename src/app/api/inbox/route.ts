import { ExtractedItem, extractSignalsFromText } from "@/lib/ai";
import { privateJson, requireTeamViewer } from "@/lib/auth";
import { sql } from "@/lib/db";

export async function GET(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const status = new URL(request.url).searchParams.get("status");
  const signals = await sql(
    `select * from ingested_signals
     where ($1::text is null or status = $1)
     order by case when status = 'pending' then 0 else 1 end, occurred_at desc, id desc
     limit 50`,
    [status],
  );
  return privateJson({ signals });
}

export async function POST(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const body = (await request.json()) as {
    source?: string;
    title?: string;
    raw_content?: string;
    author?: string;
  };
  if (!body.raw_content?.trim()) {
    return privateJson({ error: "Content is required" }, 400);
  }
  const source = body.source || "granola";
  const title = body.title?.trim() || `${source} notes`;
  const extracted = await extractSignalsFromText(
    source,
    title,
    body.raw_content,
  );

  const rows = await sql(
    `insert into ingested_signals (source, title, raw_content, author, extracted_items, status)
     values ($1, $2, $3, $4, $5::jsonb, 'pending') returning *`,
    [
      source,
      title,
      body.raw_content.trim(),
      body.author?.trim() || auth.name,
      JSON.stringify(extracted),
    ],
  );
  return privateJson({ signal: rows[0] }, 201);
}

export async function PATCH(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const body = (await request.json()) as {
    id?: number;
    status?: "pending" | "reviewed" | "archived";
    promoteItem?: ExtractedItem & { owner_id?: number | null };
  };
  if (!body.id) return privateJson({ error: "Signal id is required" }, 400);

  let created: unknown = null;
  if (body.promoteItem) {
    const item = body.promoteItem;
    if (item.type === "issue") {
      const r = await sql(
        `insert into issues (title, description, scope, owner_id, source)
         values ($1, $2, $3, $4, 'ai_inbox') returning *`,
        [
          item.title,
          item.notes ?? "",
          item.scope === "long_term" ? "long_term" : "short_term",
          item.owner_id ?? null,
        ],
      );
      created = { kind: "issue", record: r[0] };
    } else if (item.type === "todo") {
      const due = new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);
      const r = await sql(
        `insert into todos (title, owner_id, due_date) values ($1, $2, $3) returning *`,
        [item.title, item.owner_id ?? null, due],
      );
      created = { kind: "todo", record: r[0] };
    }
  }

  if (body.status) {
    await sql(`update ingested_signals set status = $2 where id = $1`, [
      body.id,
      body.status,
    ]);
  }

  const updated = await sql(`select * from ingested_signals where id = $1`, [
    body.id,
  ]);
  return privateJson({ signal: updated[0] ?? null, created });
}
