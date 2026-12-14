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
} from "@/lib/integrations/google-sheets";
import { getSecretStatusList } from "@/lib/integrations/status";
import { DEFAULT_GOOGLE_SHEET_ID, ensureIntegrationDefaults } from "@/lib/seed";

const STALE_MS = 60 * 60 * 1000; // 60 minutes

const PULL_PROVIDERS = new Set([
  "hubspot",
  "command_center",
  "slack",
  "email",
  "google_sheets",
  "notion",
  "jira",
]);

interface ProviderResult {
  provider: string;
  label: string;
  status: "ok" | "error" | "skipped";
  message: string;
}

export async function POST(request: Request) {
  const auth = await requireTeamViewer(request);
  if (auth instanceof Response) return auth;

  const body = (await request.json().catch(() => ({}))) as {
    staleOnly?: boolean;
  };
  const staleOnly = Boolean(body.staleOnly);

  await ensureIntegrationDefaults();

  const secretStatuses = getSecretStatusList().filter((s) =>
    PULL_PROVIDERS.has(s.provider),
  );
  const configured = secretStatuses.filter((s) => s.configured);

  const configs = await sql<{
    provider: string;
    settings: Record<string, unknown>;
    last_synced_at: string | null;
  }>(
    `select provider, settings, last_synced_at from integration_configs`,
  );
  const cfgMap = new Map(configs.map((c) => [c.provider, c]));

  const now = Date.now();
  const results: ProviderResult[] = [];

  await Promise.all(
    configured.map(async (s) => {
      const cfg = cfgMap.get(s.provider);
      const settings = cfg?.settings ?? {};

      if (staleOnly && cfg?.last_synced_at) {
        const ageMs = now - new Date(cfg.last_synced_at).getTime();
        if (Number.isFinite(ageMs) && ageMs < STALE_MS) {
          results.push({
            provider: s.provider,
            label: s.label,
            status: "skipped",
            message: "Recently synced",
          });
          return;
        }
      }

      try {
        let message = "";
        if (s.provider === "hubspot") {
          message = (await syncHubSpotMetrics()).message;
        } else if (s.provider === "command_center") {
          message = (await syncCommandCenterMetrics()).message;
        } else if (s.provider === "slack") {
          const channels = Array.isArray(settings.ingestChannels)
            ? (settings.ingestChannels as string[])
            : ["#leadership"];
          message = (await syncSlackChannels(channels)).message;
        } else if (s.provider === "email") {
          const query = String(settings.query ?? "newer_than:7d");
          message = (await syncGmailMessages(query)).message;
        } else if (s.provider === "notion") {
          const dbId = String(settings.processesDatabaseId ?? "");
          message = (await syncNotionProcesses(dbId)).message;
        } else if (s.provider === "jira") {
          const projectKey = String(settings.projectKey ?? "");
          message = (await syncJiraIssues(projectKey)).message;
        } else if (s.provider === "google_sheets") {
          const sheetId =
            String(settings.spreadsheetId ?? "").trim() || DEFAULT_GOOGLE_SHEET_ID;
          const meta = await fetchGoogleSheetTabs(sheetId);
          const tabs = (settings.tabs as Record<string, string>) ?? {};
          let total = 0;
          for (const target of ["scorecard", "rocks", "issues", "todos"] as const) {
            const tabName = tabs[target];
            if (tabName && meta.tabs.includes(tabName)) {
              const rows = await fetchGoogleSheetRange(sheetId, tabName);
              total += (await importRowsIntoEntity(target, rows)).imported;
            }
          }
          message = `Imported ${total} row(s) from "${meta.title}".`;
        }

        await sql(
          `update integration_configs
           set last_synced_at = now(), last_sync_status = 'ok', last_sync_message = $1
           where provider = $2`,
          [message, s.provider],
        );
        results.push({
          provider: s.provider,
          label: s.label,
          status: "ok",
          message,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Sync failed";
        await sql(
          `update integration_configs
           set last_synced_at = now(), last_sync_status = 'error', last_sync_message = $1
           where provider = $2`,
          [msg, s.provider],
        );
        results.push({
          provider: s.provider,
          label: s.label,
          status: "error",
          message: msg,
        });
      }
    }),
  );

  const okCount = results.filter((r) => r.status === "ok").length;
  const errCount = results.filter((r) => r.status === "error").length;

  return privateJson({
    ok: errCount === 0,
    configuredCount: configured.length,
    syncedCount: okCount,
    errorCount: errCount,
    results,
  });
}
