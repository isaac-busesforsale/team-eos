import { sql } from "@/lib/db";
import { getRecentWeekStarts } from "@/lib/seed";

export interface SyncResult {
  synced: number;
  message: string;
}

const METRIC_KEY_TO_NAME: Record<string, { name: string; unit: string; goal: number }> = {
  high_intent_visitors: {
    name: "High-intent visitors + hot leads (each person once)",
    unit: "leads",
    goal: 26464,
  },
  purchase_inquiries: {
    name: "Purchase inquiries (called or filled in a form)",
    unit: "inquiries",
    goal: 1654,
  },
  first_proposal_closed_won: {
    name: "Closed-won deals with a bus from first inventory proposal",
    unit: "deals",
    goal: 9,
  },
  gross_profit_ytd: {
    name: "Gross profit vs $2.75M target",
    unit: "$",
    goal: 2035275,
  },
  returning_referred_sqls: {
    name: "New SQLs from returning customers + referred first-time buyers",
    unit: "SQLs",
    goal: 11,
  },
  aged_inventory_180_plus: {
    name: "Aged inventory (180+ days)",
    unit: "buses",
    goal: 50,
  },
  sales_ready_rate_pct: {
    name: "Sales-ready inventory rate",
    unit: "%",
    goal: 75,
  },
};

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
      METRIC_KEY_TO_NAME.purchase_inquiries.name,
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

export async function syncCommandCenterMetrics(): Promise<SyncResult> {
  const apiUrl = process.env.COMMAND_CENTER_API_URL?.trim();
  const apiKey = process.env.COMMAND_CENTER_API_KEY?.trim();

  if (!apiUrl || !apiKey) {
    return {
      synced: 0,
      message:
        "COMMAND_CENTER_API_URL and COMMAND_CENTER_API_KEY are not set yet. Share the JSON contract below with Neal's team and add both values in App Secrets.",
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(apiUrl);
    if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
      throw new Error("Unsupported protocol");
    }
  } catch {
    throw new Error("COMMAND_CENTER_API_URL must be a valid http(s) URL");
  }

  const res = await fetch(parsedUrl.toString(), {
    method: "GET",
    headers: {
      authorization: `Bearer ${apiKey}`,
      accept: "application/json",
    },
  });

  if (!res.ok) {
    throw new Error(`Command Center API returned ${res.status}`);
  }

  const payload = (await res.json()) as {
    week_start?: string;
    metrics?: Array<{ key?: string; name?: string; value?: number; unit?: string; goal?: number }>;
  };

  const weekStart =
    payload.week_start && /^\d{4}-\d{2}-\d{2}$/.test(payload.week_start)
      ? payload.week_start
      : getRecentWeekStarts(1)[0];

  const items = Array.isArray(payload.metrics) ? payload.metrics : [];
  let synced = 0;

  for (const item of items) {
    if (typeof item.value !== "number" || !Number.isFinite(item.value)) continue;
    const mapped = item.key ? METRIC_KEY_TO_NAME[item.key] : undefined;
    const metricName = mapped?.name || item.name?.trim() || item.key?.trim();
    if (!metricName) continue;

    await upsertScorecardValue(
      metricName,
      item.unit || mapped?.unit || "",
      item.goal ?? mapped?.goal ?? 0,
      weekStart,
      item.value,
    );
    synced++;
  }

  return {
    synced,
    message: `Synced ${synced} Command Center metric(s) for week of ${weekStart}.`,
  };
}
