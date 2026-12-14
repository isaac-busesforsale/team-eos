import { privateJson, requireTeamViewer } from "@/lib/auth";
import { sql } from "@/lib/db";
import {
  syncCommandCenterMetrics,
  syncHubSpotMetrics,
} from "@/lib/integrations/busesforsale";
import {
  syncGmailMessages,
  syncJiraIssues,
  syncNotionProcesses,
  syncSlackChannels,
} from "@/lib/integrations/connectors";
import {
  fetchGoogleSheetRange,
  fetchGoogleSheetTabs,
  importRowsIntoEntity,
  parseCsvRows,
} from "@/lib/integrations/google-sheets";
import { getSecretStatusList } from "@/lib/integrations/status";
import { DEFAULT_GOOGLE_SHEET_ID, ensureIntegrationDefaults } from "@/lib/seed";

export async function GET(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  await ensureIntegrationDefaults();
  const configs = await sql(
    `select provider, settings, last_synced_at, last_sync_status, last_sync_message
     from integration_configs order by provider asc`,
  );

  return privateJson({
    secrets: getSecretStatusList(),
    configs,
  });
}

export async function PUT(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const body = (await request.json()) as {
    provider?: string;
    settings?: Record<string, unknown>;
  };
  if (!body.provider) {
    return privateJson({ error: "provider is required" }, 400);
  }
  const rows = await sql(
    `insert into integration_configs (provider, settings, updated_at)
     values ($1, $2::jsonb, now())
     on conflict (provider) do update
       set settings = excluded.settings, updated_at = now()
     returning *`,
    [body.provider, JSON.stringify(body.settings ?? {})],
  );
  return privateJson({ config: rows[0] });
}

export async function POST(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const body = (await request.json()) as {
    provider?: string;
    csvText?: string;
    target?: "scorecard" | "rocks" | "issues" | "todos";
  };
  const provider = body.provider;
  if (!provider) {
    return privateJson({ error: "provider is required" }, 400);
  }

  try {
    if (provider === "google_sheets_csv") {
      const target = body.target || "scorecard";
      const rows = parseCsvRows(body.csvText ?? "");
      const res = await importRowsIntoEntity(target, rows);
      await sql(
        `update integration_configs
         set last_synced_at = now(), last_sync_status = 'ok', last_sync_message = $1
         where provider = 'google_sheets'`,
        [`Imported ${res.imported} ${target} row(s) from CSV.`],
      );
      return privateJson({ ok: true, ...res, message: `Imported ${res.imported} ${target} row(s) from CSV.` });
    }

    const cfgRows = await sql<{ settings: Record<string, unknown> }>(
      `select settings from integration_configs where provider = $1`,
      [provider],
    );
    const settings = cfgRows[0]?.settings ?? {};

    let message = "";
    if (provider === "hubspot") {
      const res = await syncHubSpotMetrics();
      message = res.message;
    } else if (provider === "command_center") {
      const res = await syncCommandCenterMetrics();
      message = res.message;
    } else if (provider === "google_sheets") {
      const sheetId =
        String(settings.spreadsheetId ?? "").trim() || DEFAULT_GOOGLE_SHEET_ID;
      const meta = await fetchGoogleSheetTabs(sheetId);
      const tabs = (settings.tabs as Record<string, string>) ?? {};
      let total = 0;
      for (const target of ["scorecard", "rocks", "issues", "todos"] as const) {
        const tabName = tabs[target];
        if (tabName && meta.tabs.includes(tabName)) {
          const rows = await fetchGoogleSheetRange(sheetId, tabName);
          const r = await importRowsIntoEntity(target, rows);
          total += r.imported;
        }
      }
      message = `Connected to "${meta.title}" (${meta.tabs.length} tabs found). Imported ${total} row(s).`;
    } else if (provider === "slack") {
      const channels = Array.isArray(settings.ingestChannels)
        ? (settings.ingestChannels as string[])
        : ["#leadership"];
      const res = await syncSlackChannels(channels);
      message = res.message;
    } else if (provider === "email") {
      const query = String(settings.query ?? "newer_than:7d");
      const res = await syncGmailMessages(query);
      message = res.message;
    } else if (provider === "notion") {
      const dbId = String(settings.processesDatabaseId ?? "");
      const res = await syncNotionProcesses(dbId);
      message = res.message;
    } else if (provider === "jira") {
      const projectKey = String(settings.projectKey ?? "");
      const res = await syncJiraIssues(projectKey);
      message = res.message;
    } else {
      return privateJson({ error: `Unknown provider: ${provider}` }, 400);
    }

    await sql(
      `update integration_configs
       set last_synced_at = now(), last_sync_status = 'ok', last_sync_message = $2
       where provider = $1`,
      [provider, message],
    );
    return privateJson({ ok: true, message });
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : "Sync failed";
    await sql(
      `update integration_configs
       set last_synced_at = now(), last_sync_status = 'error', last_sync_message = $2
       where provider = $1`,
      [provider, errMsg],
    );
    return privateJson({ ok: false, message: errMsg }, 400);
  }
}
