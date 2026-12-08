import { sql } from "../db";
import { getCurrentQuarter, getRecentWeekStarts } from "../seed";

function base64UrlEncode(data: Uint8Array | string): string {
  const bytes =
    typeof data === "string" ? new TextEncoder().encode(data) : data;
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const clean = pem
    .replace(/-----BEGIN [A-Z ]+-----/g, "")
    .replace(/-----END [A-Z ]+-----/g, "")
    .replace(/\s+/g, "");
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

async function getGoogleAccessToken(serviceAccountJson: string): Promise<string> {
  const sa = JSON.parse(serviceAccountJson) as {
    client_email: string;
    private_key: string;
    token_uri?: string;
  };
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: sa.client_email,
      scope: "https://www.googleapis.com/auth/spreadsheets.readonly",
      aud: sa.token_uri ?? "https://oauth2.googleapis.com/token",
      exp: now + 3600,
      iat: now,
    }),
  );
  const signingInput = `${header}.${claim}`;
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(sa.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(signingInput),
  );
  const assertion = `${signingInput}.${base64UrlEncode(new Uint8Array(sig))}`;

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  if (!tokenRes.ok) {
    throw new Error(`Google OAuth token exchange failed (${tokenRes.status})`);
  }
  const tokenData = (await tokenRes.json()) as { access_token: string };
  return tokenData.access_token;
}

export async function fetchGoogleSheetTabs(
  spreadsheetId: string,
): Promise<{ title: string; tabs: string[] }> {
  const saJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  if (!saJson) {
    throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON is not configured.");
  }
  const token = await getGoogleAccessToken(saJson);
  const encodedId = encodeURIComponent(spreadsheetId);
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodedId}?fields=properties.title,sheets.properties.title`,
    { headers: { authorization: `Bearer ${token}` } },
  );
  if (!res.ok) {
    throw new Error(`Google Sheets API returned ${res.status}`);
  }
  const data = (await res.json()) as {
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string } }>;
  };
  return {
    title: data.properties?.title ?? "EOS Spreadsheet",
    tabs: (data.sheets ?? [])
      .map((s) => s.properties?.title ?? "")
      .filter(Boolean),
  };
}

export async function fetchGoogleSheetRange(
  spreadsheetId: string,
  tabName: string,
): Promise<string[][]> {
  const saJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  if (!saJson) {
    throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON is not configured.");
  }
  const token = await getGoogleAccessToken(saJson);
  const encodedId = encodeURIComponent(spreadsheetId);
  const range = encodeURIComponent(`${tabName}!A1:Z200`);
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodedId}/values/${range}`,
    { headers: { authorization: `Bearer ${token}` } },
  );
  if (!res.ok) {
    throw new Error(`Failed reading tab "${tabName}" (${res.status})`);
  }
  const data = (await res.json()) as { values?: string[][] };
  return data.values ?? [];
}

export function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    if (inQuotes) {
      if (ch === '"' && csvText[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.trim());
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c !== "")) rows.push(row);
  return rows;
}

async function resolveOwnerId(ownerName: string | undefined): Promise<number | null> {
  const clean = ownerName?.trim();
  if (!clean) return null;
  const existing = await sql<{ id: number }>(
    `select id from team_members where lower(name) = lower($1) limit 1`,
    [clean],
  );
  if (existing[0]) return existing[0].id;
  const created = await sql<{ id: number }>(
    `insert into team_members (name) values ($1) returning id`,
    [clean],
  );
  return created[0]?.id ?? null;
}

export async function importRowsIntoEntity(
  target: "scorecard" | "rocks" | "issues" | "todos",
  rows: string[][],
): Promise<{ imported: number }> {
  if (rows.length < 2) return { imported: 0 };
  const headers = rows[0].map((h) => h.toLowerCase().trim());
  const dataRows = rows.slice(1);
  let imported = 0;

  if (target === "rocks") {
    const quarter = getCurrentQuarter();
    for (const r of dataRows) {
      const title = r[headers.findIndex((h) => h.includes("rock") || h.includes("title") || h.includes("name"))] || r[0];
      if (!title) continue;
      const ownerIdx = headers.findIndex((h) => h.includes("owner") || h.includes("who"));
      const statusIdx = headers.findIndex((h) => h.includes("status"));
      const qIdx = headers.findIndex((h) => h.includes("quarter"));
      const rawStatus = (statusIdx >= 0 ? r[statusIdx] : "on_track").toLowerCase();
      const status = rawStatus.includes("off")
        ? "off_track"
        : rawStatus.includes("done") || rawStatus.includes("complete")
          ? "done"
          : "on_track";
      const ownerId = await resolveOwnerId(ownerIdx >= 0 ? r[ownerIdx] : undefined);
      await sql(
        `insert into rocks (quarter, title, owner_id, status) values ($1, $2, $3, $4)`,
        [qIdx >= 0 && r[qIdx] ? r[qIdx] : quarter, title, ownerId, status],
      );
      imported++;
    }
  } else if (target === "issues") {
    for (const r of dataRows) {
      const title = r[headers.findIndex((h) => h.includes("issue") || h.includes("title"))] || r[0];
      if (!title) continue;
      const descIdx = headers.findIndex((h) => h.includes("desc") || h.includes("note"));
      const scopeIdx = headers.findIndex((h) => h.includes("scope") || h.includes("type"));
      const ownerIdx = headers.findIndex((h) => h.includes("owner") || h.includes("who"));
      const scope =
        scopeIdx >= 0 && r[scopeIdx]?.toLowerCase().includes("long")
          ? "long_term"
          : "short_term";
      const ownerId = await resolveOwnerId(ownerIdx >= 0 ? r[ownerIdx] : undefined);
      await sql(
        `insert into issues (title, description, scope, owner_id, source)
         values ($1, $2, $3, $4, 'google_sheets')`,
        [title, descIdx >= 0 ? r[descIdx] ?? "" : "", scope, ownerId],
      );
      imported++;
    }
  } else if (target === "todos") {
    for (const r of dataRows) {
      const title = r[headers.findIndex((h) => h.includes("todo") || h.includes("to-do") || h.includes("title") || h.includes("action"))] || r[0];
      if (!title) continue;
      const ownerIdx = headers.findIndex((h) => h.includes("owner") || h.includes("who"));
      const dueIdx = headers.findIndex((h) => h.includes("due") || h.includes("date"));
      const ownerId = await resolveOwnerId(ownerIdx >= 0 ? r[ownerIdx] : undefined);
      await sql(
        `insert into todos (title, owner_id, due_date) values ($1, $2, $3)`,
        [title, ownerId, dueIdx >= 0 ? r[dueIdx] ?? "" : ""],
      );
      imported++;
    }
  } else if (target === "scorecard") {
    const weeks = getRecentWeekStarts(13);
    const latestWeek = weeks[weeks.length - 1];
    for (const r of dataRows) {
      const name = r[headers.findIndex((h) => h.includes("metric") || h.includes("measurable") || h.includes("kpi") || h.includes("name"))] || r[0];
      if (!name) continue;
      const ownerIdx = headers.findIndex((h) => h.includes("owner") || h.includes("who"));
      const goalIdx = headers.findIndex((h) => h.includes("goal") || h.includes("target"));
      const unitIdx = headers.findIndex((h) => h.includes("unit"));
      const rawGoal = goalIdx >= 0 ? r[goalIdx] ?? "0" : "0";
      const op = rawGoal.trim().startsWith("<=")
        ? "<="
        : rawGoal.trim().startsWith("=")
          ? "="
          : ">=";
      const goalVal = Number(rawGoal.replace(/[^0-9.-]/g, "")) || 0;
      const ownerId = await resolveOwnerId(ownerIdx >= 0 ? r[ownerIdx] : undefined);
      const created = await sql<{ id: number }>(
        `insert into scorecard_metrics (name, owner_id, goal_operator, goal_value, unit)
         values ($1, $2, $3, $4, $5) returning id`,
        [name, ownerId, op, goalVal, unitIdx >= 0 ? r[unitIdx] ?? "" : ""],
      );
      const metricId = created[0].id;
      // Import any numeric columns after goal as weekly values
      const numericCols = r
        .map((val, idx) => ({ idx, num: Number(val.replace(/[^0-9.-]/g, "")) }))
        .filter((c) => c.idx > Math.max(goalIdx, 1) && !Number.isNaN(c.num) && r[c.idx] !== "");
      if (numericCols.length > 0) {
        const recent = numericCols.slice(-weeks.length);
        for (let i = 0; i < recent.length; i++) {
          const wk = weeks[weeks.length - recent.length + i] ?? latestWeek;
          await sql(
            `insert into scorecard_entries (metric_id, week_start, value)
             values ($1, $2, $3) on conflict (metric_id, week_start) do update set value = excluded.value`,
            [metricId, wk, recent[i].num],
          );
        }
      }
      imported++;
    }
  }

  return { imported };
}
