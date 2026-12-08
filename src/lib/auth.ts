import { requireIdentity } from "../../cursor/identity";
import { sql } from "./db";
import { ensureSampleData } from "./seed";

export interface TeamMemberRow {
  id: number;
  sub: string | null;
  name: string;
  email: string;
  role_title: string;
}

export interface AuthContext {
  sub: string;
  name: string;
  email: string;
  kind: "person" | "key";
  simulated: boolean;
  member: TeamMemberRow | null;
}

export function privateJson(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}

export async function requireTeamViewer(
  request: Request,
): Promise<AuthContext | Response> {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;

  let member: TeamMemberRow | null = null;
  if (identity.kind === "person") {
    const displayName = identity.name || identity.email || "Team Member";
    const rows = await sql<TeamMemberRow>(
      `insert into team_members (sub, name, email)
       values ($1, $2, $3)
       on conflict (sub) do update
         set name = case when excluded.name <> '' then excluded.name else team_members.name end,
             email = case when excluded.email <> '' then excluded.email else team_members.email end
       returning id, sub, name, email, role_title`,
      [identity.sub, displayName, identity.email ?? ""],
    );
    member = rows[0] ?? null;
  }

  await ensureSampleData();

  return {
    sub: identity.sub,
    name: identity.name || identity.email || "Caller",
    email: identity.email ?? "",
    kind: identity.kind,
    simulated: identity.simulated,
    member,
  };
}
