import { privateJson, requireTeamViewer } from "@/lib/auth";
import { sql } from "@/lib/db";

export async function GET(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const rows = await sql(`select * from vto where id = 1`);
  return privateJson({
    vto: rows[0] ?? {
      id: 1,
      company_name: "Our Company",
      core_values: [],
      core_focus_purpose: "",
      core_focus_niche: "",
      ten_year_target: "",
      marketing_strategy: {
        targetMarket: "",
        threeUniques: ["", "", ""],
        provenProcess: "",
        guarantee: "",
      },
      three_year_picture: {
        futureDate: "",
        revenue: "",
        profit: "",
        measurables: "",
        whatDoesItLookLike: [],
      },
      one_year_plan: {
        futureDate: "",
        revenue: "",
        profit: "",
        measurables: "",
        goals: [],
      },
    },
  });
}

export async function PUT(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const body = (await request.json()) as Record<string, unknown>;
  const rows = await sql(
    `insert into vto (
      id, company_name, core_values, core_focus_purpose, core_focus_niche,
      ten_year_target, marketing_strategy, three_year_picture, one_year_plan,
      updated_at, updated_by
    ) values (1, $1, $2::jsonb, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb, now(), $9)
    on conflict (id) do update set
      company_name = excluded.company_name,
      core_values = excluded.core_values,
      core_focus_purpose = excluded.core_focus_purpose,
      core_focus_niche = excluded.core_focus_niche,
      ten_year_target = excluded.ten_year_target,
      marketing_strategy = excluded.marketing_strategy,
      three_year_picture = excluded.three_year_picture,
      one_year_plan = excluded.one_year_plan,
      updated_at = now(),
      updated_by = excluded.updated_by
    returning *`,
    [
      String(body.company_name ?? "Our Company"),
      JSON.stringify(body.core_values ?? []),
      String(body.core_focus_purpose ?? ""),
      String(body.core_focus_niche ?? ""),
      String(body.ten_year_target ?? ""),
      JSON.stringify(body.marketing_strategy ?? {}),
      JSON.stringify(body.three_year_picture ?? {}),
      JSON.stringify(body.one_year_plan ?? {}),
      auth.name,
    ],
  );
  return privateJson({ vto: rows[0] });
}
