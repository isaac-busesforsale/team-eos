import { runEosCoach } from "@/lib/ai";
import { privateJson, requireTeamViewer } from "@/lib/auth";
import { sql } from "@/lib/db";

export async function GET(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const messages = await sql(
    `select id, role, content, created_at, created_by
     from coach_messages
     where session_id = 'default'
     order by id asc limit 60`,
  );
  return privateJson({ messages });
}

export async function POST(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const body = (await request.json()) as { question?: string };
  const question = body.question?.trim();
  if (!question) {
    return privateJson({ error: "Question is required" }, 400);
  }

  await sql(
    `insert into coach_messages (session_id, role, content, created_by)
     values ('default', 'user', $1, $2)`,
    [question, auth.name],
  );

  const { reply, provider } = await runEosCoach(question, auth.name);

  const assistantRows = await sql(
    `insert into coach_messages (session_id, role, content, created_by)
     values ('default', 'assistant', $1, $2)
     returning id, role, content, created_at, created_by`,
    [reply, provider],
  );

  return privateJson({ message: assistantRows[0], provider }, 201);
}

export async function DELETE(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  await sql(`delete from coach_messages where session_id = 'default'`);
  return privateJson({ cleared: true });
}
