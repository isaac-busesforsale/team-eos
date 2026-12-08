import { extractSignalsFromText } from "../ai";
import { sql } from "../db";

export async function syncSlackChannels(channelNames: string[]): Promise<{
  ingested: number;
  message: string;
}> {
  const token = process.env.SLACK_BOT_TOKEN?.trim();
  if (!token) {
    return {
      ingested: 0,
      message: "SLACK_BOT_TOKEN is not configured yet. Bind it in App Secrets to enable live Slack sync.",
    };
  }

  const listRes = await fetch(
    "https://slack.com/api/conversations.list?types=public_channel,private_channel&limit=200",
    { headers: { authorization: `Bearer ${token}` } },
  );
  const listData = (await listRes.json()) as {
    ok: boolean;
    error?: string;
    channels?: Array<{ id: string; name: string }>;
  };
  if (!listData.ok) {
    throw new Error(`Slack API error: ${listData.error ?? "unknown"}`);
  }

  const wanted = new Set(
    channelNames.map((c) => c.replace(/^#/, "").trim().toLowerCase()),
  );
  const matched = (listData.channels ?? []).filter((ch) =>
    wanted.has(ch.name.toLowerCase()),
  );

  let ingested = 0;
  for (const ch of matched) {
    const histRes = await fetch(
      `https://slack.com/api/conversations.history?channel=${encodeURIComponent(ch.id)}&limit=15`,
      { headers: { authorization: `Bearer ${token}` } },
    );
    const histData = (await histRes.json()) as {
      ok: boolean;
      messages?: Array<{ ts: string; text?: string; user?: string }>;
    };
    if (!histData.ok || !histData.messages?.length) continue;

    const combined = histData.messages
      .filter((m) => m.text && m.text.trim().length > 12)
      .map((m) => m.text)
      .join("\n---\n");
    if (!combined) continue;

    const extId = `slack:${ch.id}:${histData.messages[0].ts}`;
    const existing = await sql<{ id: number }>(
      `select id from ingested_signals where external_id = $1 limit 1`,
      [extId],
    );
    if (existing.length > 0) continue;

    const extracted = await extractSignalsFromText("slack", `#${ch.name} recent thread`, combined);
    await sql(
      `insert into ingested_signals (source, external_id, title, raw_content, author, extracted_items, status)
       values ('slack', $1, $2, $3, $4, $5::jsonb, 'pending')`,
      [extId, `#${ch.name} digest`, combined.slice(0, 6000), "Slack Sync", JSON.stringify(extracted)],
    );
    ingested++;
  }

  return {
    ingested,
    message: `Scanned ${matched.length} channel(s), ingested ${ingested} new digest(s).`,
  };
}

export async function postL10RecapToSlack(
  channelName: string,
  markdownText: string,
): Promise<{ posted: boolean; message: string }> {
  const token = process.env.SLACK_BOT_TOKEN?.trim();
  if (!token) {
    return {
      posted: false,
      message: "SLACK_BOT_TOKEN not configured; copied recap locally instead.",
    };
  }
  const cleanChannel = channelName.replace(/^#/, "").trim();
  const res = await fetch("https://slack.com/api/chat.postMessage", {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      channel: cleanChannel,
      text: markdownText,
    }),
  });
  const data = (await res.json()) as { ok: boolean; error?: string };
  if (!data.ok) {
    throw new Error(`Slack post failed: ${data.error ?? "unknown"}`);
  }
  return { posted: true, message: `Posted L10 recap to #${cleanChannel}.` };
}

export async function syncGmailMessages(query: string): Promise<{
  ingested: number;
  message: string;
}> {
  const clientId = process.env.GMAIL_CLIENT_ID?.trim();
  const clientSecret = process.env.GMAIL_CLIENT_SECRET?.trim();
  const refreshToken = process.env.GMAIL_REFRESH_TOKEN?.trim();
  if (!clientId || !clientSecret || !refreshToken) {
    return {
      ingested: 0,
      message: "Gmail OAuth secrets are not configured yet. Bind them in App Secrets to sync emails.",
    };
  }

  const tokRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  if (!tokRes.ok) throw new Error(`Gmail token refresh failed (${tokRes.status})`);
  const { access_token } = (await tokRes.json()) as { access_token: string };

  const listRes = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=10&q=${encodeURIComponent(query)}`,
    { headers: { authorization: `Bearer ${access_token}` } },
  );
  if (!listRes.ok) throw new Error(`Gmail list failed (${listRes.status})`);
  const listData = (await listRes.json()) as {
    messages?: Array<{ id: string }>;
  };

  let ingested = 0;
  for (const m of listData.messages ?? []) {
    const extId = `gmail:${m.id}`;
    const exists = await sql<{ id: number }>(
      `select id from ingested_signals where external_id = $1 limit 1`,
      [extId],
    );
    if (exists.length > 0) continue;

    const msgRes = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(m.id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From`,
      { headers: { authorization: `Bearer ${access_token}` } },
    );
    if (!msgRes.ok) continue;
    const msg = (await msgRes.json()) as {
      snippet?: string;
      payload?: { headers?: Array<{ name: string; value: string }> };
    };
    const subject =
      msg.payload?.headers?.find((h) => h.name === "Subject")?.value ??
      "Leadership Email";
    const from =
      msg.payload?.headers?.find((h) => h.name === "From")?.value ?? "Email";
    const body = msg.snippet ?? "";
    const extracted = await extractSignalsFromText("email", subject, body);
    await sql(
      `insert into ingested_signals (source, external_id, title, raw_content, author, extracted_items, status)
       values ('email', $1, $2, $3, $4, $5::jsonb, 'pending')`,
      [extId, subject, body, from, JSON.stringify(extracted)],
    );
    ingested++;
  }

  return { ingested, message: `Ingested ${ingested} new email signal(s).` };
}

export async function syncNotionProcesses(databaseId: string): Promise<{
  ingested: number;
  message: string;
}> {
  const apiKey = process.env.NOTION_API_KEY?.trim();
  if (!apiKey || !databaseId.trim()) {
    return {
      ingested: 0,
      message: "NOTION_API_KEY or Notion Database ID is not configured yet.",
    };
  }
  const res = await fetch(
    `https://api.notion.com/v1/databases/${encodeURIComponent(databaseId.trim())}/query`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "notion-version": "2022-06-28",
        "content-type": "application/json",
      },
      body: JSON.stringify({ page_size: 25 }),
    },
  );
  if (!res.ok) throw new Error(`Notion API returned ${res.status}`);
  const data = (await res.json()) as {
    results?: Array<{
      id: string;
      url?: string;
      properties?: Record<string, { title?: Array<{ plain_text?: string }> }>;
    }>;
  };
  let ingested = 0;
  for (const page of data.results ?? []) {
    const titleProp = Object.values(page.properties ?? {}).find(
      (p) => Array.isArray(p.title) && p.title.length > 0,
    );
    const title = titleProp?.title?.map((t) => t.plain_text ?? "").join("") || "Untitled Process";
    const existing = await sql<{ id: number }>(
      `select id from core_processes where lower(name) = lower($1) limit 1`,
      [title],
    );
    if (existing.length > 0) continue;
    await sql(
      `insert into core_processes (name, description, notion_url, fba_score)
       values ($1, 'Synced from Notion', $2, 75)`,
      [title, page.url ?? ""],
    );
    ingested++;
  }
  return { ingested, message: `Imported ${ingested} new Core Process(es) from Notion.` };
}

export async function syncJiraIssues(projectKey: string): Promise<{
  ingested: number;
  message: string;
}> {
  const baseUrl = process.env.JIRA_BASE_URL?.trim();
  const email = process.env.JIRA_EMAIL?.trim();
  const token = process.env.JIRA_API_TOKEN?.trim();
  if (!baseUrl || !email || !token || !projectKey.trim()) {
    return {
      ingested: 0,
      message: "Jira credentials or project key are not configured yet.",
    };
  }
  const parsed = new URL(baseUrl);
  if (parsed.protocol !== "https:") {
    throw new Error("JIRA_BASE_URL must use https://");
  }
  const auth = Buffer.from(`${email}:${token}`).toString("base64");
  const jql = `project = "${projectKey.trim().replace(/"/g, "")}" AND statusCategory != Done ORDER BY updated DESC`;
  const res = await fetch(
    `${parsed.origin}/rest/api/3/search/jql?maxResults=15&jql=${encodeURIComponent(jql)}`,
    {
      headers: {
        authorization: `Basic ${auth}`,
        accept: "application/json",
      },
    },
  );
  if (!res.ok) throw new Error(`Jira API returned ${res.status}`);
  const data = (await res.json()) as {
    issues?: Array<{ key: string; fields?: { summary?: string } }>;
  };
  let ingested = 0;
  for (const item of data.issues ?? []) {
    const extId = `jira:${item.key}`;
    const exists = await sql<{ id: number }>(
      `select id from ingested_signals where external_id = $1 limit 1`,
      [extId],
    );
    if (exists.length > 0) continue;
    const summary = `${item.key}: ${item.fields?.summary ?? "Jira Issue"}`;
    await sql(
      `insert into ingested_signals (source, external_id, title, raw_content, author, extracted_items, status)
       values ('jira', $1, $2, $3, 'Jira Sync', $4::jsonb, 'pending')`,
      [
        extId,
        summary,
        summary,
        JSON.stringify([{ type: "issue", title: summary, scope: "short_term" }]),
      ],
    );
    ingested++;
  }
  return { ingested, message: `Ingested ${ingested} open Jira item(s) into Signal Inbox.` };
}
