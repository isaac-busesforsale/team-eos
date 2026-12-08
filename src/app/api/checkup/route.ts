import { privateJson, requireTeamViewer } from "@/lib/auth";
import { sql } from "@/lib/db";
import { CHECKUP_QUESTIONS } from "@/lib/seed";

export async function GET(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const checkups = await sql(
    `select * from org_checkups order by taken_at desc, id desc`,
  );
  return privateJson({ questions: CHECKUP_QUESTIONS, checkups });
}

export async function POST(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const body = (await request.json()) as {
    answers?: number[];
    taken_at?: string;
  };
  const answers = Array.isArray(body.answers)
    ? body.answers.slice(0, 20).map((n) => Math.max(1, Math.min(5, Number(n) || 3)))
    : [];
  if (answers.length !== 20) {
    return privateJson({ error: "All 20 question scores (1–5) are required" }, 400);
  }

  const totalScore = answers.reduce((a, b) => a + b, 0);
  const groups: Record<string, number[]> = {};
  CHECKUP_QUESTIONS.forEach((q, idx) => {
    groups[q.component] ??= [];
    groups[q.component].push(answers[idx]);
  });
  const componentScores: Record<string, number> = {};
  for (const [k, vals] of Object.entries(groups)) {
    componentScores[k] = Math.round(
      (vals.reduce((a, b) => a + b, 0) / (vals.length * 5)) * 100,
    );
  }

  const rows = await sql(
    `insert into org_checkups (taken_at, taken_by, answers, total_score, component_scores)
     values ($1, $2, $3::jsonb, $4, $5::jsonb) returning *`,
    [
      body.taken_at || new Date().toISOString().slice(0, 10),
      auth.name,
      JSON.stringify(answers),
      totalScore,
      JSON.stringify(componentScores),
    ],
  );
  return privateJson({ checkup: rows[0] }, 201);
}
