import { timingSafeEqual } from "node:crypto";
import { extractSignalsFromText } from "@/lib/ai";
import { privateJson, requireTeamViewer } from "@/lib/auth";
import { sql } from "@/lib/db";

function secretsMatch(expected: string, provided: string): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const expectedSecret = process.env.GRANOLA_WEBHOOK_SECRET?.trim() ?? "";
  const providedSecret = request.headers.get("x-granola-secret")?.trim() ?? "";

  if (expectedSecret && providedSecret) {
    if (!secretsMatch(expectedSecret, providedSecret)) {
      return privateJson({ error: "Invalid webhook secret" }, 401);
    }
  } else {
    const auth = await requireTeamViewer(request);
    if (auth instanceof Response) return auth;
  }

  const body = (await request.json()) as {
    id?: string;
    title?: string;
    notes?: string;
    transcript?: string;
    author?: string;
  };
  const content = (body.notes || body.transcript || "").trim();
  if (!content) {
    return privateJson({ error: "notes or transcript is required" }, 400);
  }
  const title = body.title?.trim() || "Granola Call Notes";
  const extracted = await extractSignalsFromText("granola", title, content);

  const rows = await sql(
    `insert into ingested_signals (source, external_id, title, raw_content, author, extracted_items, status)
     values ('granola', $1, $2, $3, $4, $5::jsonb, 'pending') returning id, title, extracted_items`,
    [
      body.id ? `granola:${body.id}` : null,
      title,
      content.slice(0, 12000),
      body.author?.trim() || "Granola",
      JSON.stringify(extracted),
    ],
  );

  return privateJson({ ok: true, signal: rows[0] }, 201);
}
