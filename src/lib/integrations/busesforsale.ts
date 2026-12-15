import { sql } from "@/lib/db";
import { getRecentWeekStarts } from "@/lib/seed";

export interface SyncResult {
  synced: number;
  message: string;
}

async function upsertScorecardValue(
  metricName: string,
  unit: string,
  defaultGoal: number,
  weekStart: string,
  value: number,
): Promise<void> {
  const existing = await sql<{ id: number }>(
    `select id from scorecard_metrics where lower(name) = lower($1) limit 1`,
    [metricName],
  );
  let metricId = existing[0]?.id;
  if (!metricId) {
    const inserted = await sql<{ id: number }>(
      `insert into scorecard_metrics (name, goal_operator, goal_value, unit, sort_order)
       values ($1, '>=', $2, $3, 99) returning id`,
      [metricName, defaultGoal, unit],
    );
    metricId = inserted[0].id;
  }
  await sql(
    `insert into scorecard_entries (metric_id, week_start, value)
     values ($1, $2, $3)
     on conflict (metric_id, week_start) do update set value = excluded.value`,
    [metricId, weekStart, value],
  );
}

export async function syncHubSpotMetrics(): Promise<SyncResult> {
  const token = process.env.HUBSPOT_ACCESS_TOKEN?.trim();
  if (!token) {
    return {
      synced: 0,
      message:
        "HUBSPOT_ACCESS_TOKEN is not set yet. Add a HubSpot Private App token (with crm.objects.deals.read and crm.objects.contacts.read) in App Secrets to sync live pipeline metrics.",
    };
  }

  const weeks = getRecentWeekStarts(1);
  const currentWeek = weeks[0];
  const quarterStartMs = new Date(`${new Date().getFullYear()}-${String(Math.floor(new Date().getMonth() / 3) * 3 + 1).padStart(2, "0")}-01T00:00:00Z`).getTime();

  const headers = {
    authorization: `Bearer ${token}`,
    "content-type": "application/json",
  };

  let synced = 0;

  // 1. Contacts created this quarter (Purchase inquiries proxy)
  const contactsRes = await fetch("https://api.hubapi.com/crm/v3/objects/contacts/search", {
    method: "POST",
    headers,
    body: JSON.stringify({
      filterGroups: [
        {
          filters: [
            { propertyName: "createdate", operator: "GTE", value: String(quarterStartMs) },
          ],
        },
      ],
      limit: 1,
    }),
  });
  if (!contactsRes.ok) {
    throw new Error(`HubSpot contacts search failed (${contactsRes.status})`);
  }
  const contactsData = (await contactsRes.json()) as { total?: number };
  if (typeof contactsData.total === "number") {
    await upsertScorecardValue(
      "Purchase inquiries (called or filled in a form)",
      "inquiries",
      1654,
      currentWeek,
      contactsData.total,
    );
    synced++;
  }

  // 2. Closed-won deals this quarter
  const dealsRes = await fetch("https://api.hubapi.com/crm/v3/objects/deals/search", {
    method: "POST",
    headers,
    body: JSON.stringify({
      filterGroups: [
        {
          filters: [
            { propertyName: "dealstage", operator: "EQ", value: "closedwon" },
            { propertyName: "closedate", operator: "GTE", value: String(quarterStartMs) },
          ],
        },
      ],
      limit: 1,
    }),
  });
  if (dealsRes.ok) {
    const dealsData = (await dealsRes.json()) as { total?: number };
    if (typeof dealsData.total === "number") {
      await upsertScorecardValue(
        "HubSpot Closed-Won Deals (QTD)",
        "deals",
        40,
        currentWeek,
        dealsData.total,
      );
      synced++;
    }
  }

  return {
    synced,
    message: `Synced ${synced} HubSpot metric(s) for week of ${currentWeek}.`,
  };
}
