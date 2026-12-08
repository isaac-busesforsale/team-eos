import { privateJson, requireTeamViewer } from "@/lib/auth";
import { sql } from "@/lib/db";
import { ensureIntegrationDefaults } from "@/lib/seed";

export async function GET(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  await ensureIntegrationDefaults();
  const members = await sql(
    `select id, name, email, role_title from team_members order by id asc`,
  );
  const pendingSignals = await sql<{ count: string }>(
    `select count(*)::text as count from ingested_signals where status = 'pending'`,
  );

  return privateJson({
    viewer: {
      name: auth.name,
      email: auth.email,
      kind: auth.kind,
      simulated: auth.simulated,
      memberId: auth.member?.id ?? null,
    },
    teamMembers: members,
    pendingSignalsCount: Number(pendingSignals[0]?.count ?? 0),
  });
}

export async function POST(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;
  const body = (await request.json()) as {
    name?: string;
    email?: string;
    role_title?: string;
  };
  if (!body.name?.trim()) {
    return privateJson({ error: "Name is required" }, 400);
  }
  const rows = await sql(
    `insert into team_members (name, email, role_title) values ($1, $2, $3)
     returning id, name, email, role_title`,
    [body.name.trim(), body.email?.trim() ?? "", body.role_title?.trim() ?? ""],
  );
  return privateJson(rows[0], 201);
}
