import { generateL10PrepBrief } from "@/lib/ai";
import { privateJson, requireTeamViewer } from "@/lib/auth";
import { sql } from "@/lib/db";
import { postL10RecapToSlack } from "@/lib/integrations/connectors";

export async function GET(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const [meetings, briefs] = await Promise.all([
    sql(
      `select l.*, m.name as facilitator_name
       from l10_meetings l left join team_members m on m.id = l.facilitator_id
       order by l.meeting_date desc, l.id desc limit 20`,
    ),
    sql(
      `select * from l10_prep_briefs order by created_at desc limit 5`,
    ),
  ]);

  return privateJson({
    meetings,
    latestBrief: briefs[0] ?? null,
    briefs,
  });
}

export async function POST(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const body = (await request.json()) as {
    action?: "generate_prep" | "save_meeting" | "post_slack";
    meeting_date?: string;
    facilitator_id?: number | null;
    segue_notes?: string;
    headlines?: string;
    rating_scores?: Array<{ member: string; score: number }>;
    status?: string;
    summary_json?: Record<string, unknown>;
    slack_channel?: string;
    recap_text?: string;
  };

  if (body.action === "generate_prep") {
    const brief = await generateL10PrepBrief(auth.name);
    return privateJson({ brief }, 201);
  }

  if (body.action === "post_slack") {
    const cfg = await sql<{ settings: { l10RecapChannel?: string } }>(
      `select settings from integration_configs where provider = 'slack'`,
    );
    const channel =
      body.slack_channel || cfg[0]?.settings?.l10RecapChannel || "#leadership";
    const result = await postL10RecapToSlack(channel, body.recap_text ?? "");
    return privateJson(result);
  }

  const ratings = body.rating_scores ?? [];
  const avg =
    ratings.length > 0
      ? Number(
          (
            ratings.reduce((acc, r) => acc + Number(r.score || 0), 0) /
            ratings.length
          ).toFixed(1),
        )
      : null;

  const rows = await sql(
    `insert into l10_meetings (meeting_date, facilitator_id, segue_notes, headlines, rating_scores, avg_rating, status, summary_json)
     values ($1, $2, $3, $4, $5::jsonb, $6, $7, $8::jsonb) returning *`,
    [
      body.meeting_date || new Date().toISOString().slice(0, 10),
      body.facilitator_id ?? auth.member?.id ?? null,
      body.segue_notes ?? "",
      body.headlines ?? "",
      JSON.stringify(ratings),
      avg,
      body.status || "completed",
      JSON.stringify(body.summary_json ?? {}),
    ],
  );
  return privateJson({ meeting: rows[0] }, 201);
}
