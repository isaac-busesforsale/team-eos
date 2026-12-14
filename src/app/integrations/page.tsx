"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Database,
  RefreshCw,
  RotateCcw,
  Upload,
  XCircle,
} from "lucide-react";

interface SecretStatus {
  provider: string;
  label: string;
  configured: boolean;
  requiredEnvVars: string[];
  description: string;
}

interface ConfigRow {
  provider: string;
  settings: Record<string, unknown>;
  last_synced_at: string | null;
  last_sync_status: string;
  last_sync_message: string;
}

export default function IntegrationsPage() {
  const [secrets, setSecrets] = useState<SecretStatus[]>([]);
  const [configs, setConfigs] = useState<ConfigRow[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [csvTarget, setCsvTarget] = useState<
    "scorecard" | "rocks" | "issues" | "todos"
  >("scorecard");
  const [csvText, setCsvText] = useState("");

  const load = async () => {
    const res = await fetch("/api/integrations");
    if (res.ok) {
      const d = await res.json();
      setSecrets(d.secrets ?? []);
      setConfigs(d.configs ?? []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const syncProvider = async (provider: string) => {
    setBusy(provider);
    const res = await fetch("/api/integrations", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ provider }),
    });
    const d = await res.json();
    setToast(d.message || "Sync complete");
    await load();
    setBusy(null);
  };

  const importCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!csvText.trim()) return;
    setBusy("csv");
    const res = await fetch("/api/integrations", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        provider: "google_sheets_csv",
        target: csvTarget,
        csvText,
      }),
    });
    const d = await res.json();
    setToast(d.message || "Imported CSV");
    setCsvText("");
    await load();
    setBusy(null);
  };

  const runSeed = async (action: "seed" | "reset") => {
    setBusy(action);
    await fetch("/api/seed", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action }),
    });
    setToast(
      action === "seed"
        ? "Loaded clearly-labeled sample EOS data."
        : "Workspace reset to blank.",
    );
    await load();
    setBusy(null);
  };

  const gsConfig = configs.find((c) => c.provider === "google_sheets");
  const sheetId =
    String(gsConfig?.settings?.spreadsheetId ?? "") ||
    "18HKcLq1c4OjOxobDNgBv2kLvfh_yF3XcCEKsPiSs_Jc";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Integrations & Data Sync Hub
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Connect your Google Sheet EOS tracker, Slack, Granola, Gmail, Notion, and Jira — or import CSV exports immediately.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => runSeed("seed")}
            disabled={busy !== null}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Database className="w-3.5 h-3.5" /> Load Sample EOS Data
          </button>
          <button
            onClick={() => runSeed("reset")}
            disabled={busy !== null}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-700 hover:bg-rose-100"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Blank
          </button>
        </div>
      </div>

      {toast && (
        <div className="rounded-lg bg-indigo-50 border border-indigo-200 px-4 py-2.5 text-sm text-indigo-900 font-medium">
          {toast}
        </div>
      )}

      {/* Secret & Connector Status Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {secrets.map((s) => {
          const cfg = configs.find((c) => c.provider === s.provider);
          const syncable = [
            "hubspot",
            "command_center",
            "google_sheets",
            "slack",
            "email",
            "notion",
            "jira",
          ].includes(s.provider);
          return (
            <div
              key={s.provider}
              className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-slate-900 text-sm">
                    {s.label}
                  </h3>
                  {s.configured ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                      <CheckCircle2 className="w-3 h-3" /> Connected
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                      <XCircle className="w-3 h-3" /> Needs Secret
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500">{s.description}</p>
                <div className="flex flex-wrap gap-1">
                  {s.requiredEnvVars.map((envName) => (
                    <code
                      key={envName}
                      className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700"
                    >
                      {envName}
                    </code>
                  ))}
                </div>
                {cfg?.last_sync_message && (
                  <p className="text-[11px] text-slate-500 pt-1">
                    Last sync: {cfg.last_sync_message}
                  </p>
                )}
              </div>

              {syncable && (
                <button
                  onClick={() => syncProvider(s.provider)}
                  disabled={busy === s.provider}
                  className="inline-flex items-center justify-center gap-1.5 w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      busy === s.provider ? "animate-spin" : ""
                    }`}
                  />
                  {busy === s.provider ? "Syncing..." : "Sync Now"}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Command Center API Contract for Neal */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
        <div>
          <h2 className="font-semibold text-slate-900">
            Command Center Read-Only Endpoint Contract (for Neal&apos;s Team)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Expose one read-only JSON endpoint on Command Center, then add{" "}
            <code className="bg-slate-100 px-1 py-0.5 rounded">COMMAND_CENTER_API_URL</code>{" "}
            and{" "}
            <code className="bg-slate-100 px-1 py-0.5 rounded">COMMAND_CENTER_API_KEY</code>{" "}
            in App Secrets. Clicking <strong>Sync Now</strong> on the Command Center card above will pull these metrics straight into your Scorecard.
          </p>
        </div>
        <pre className="rounded-lg bg-slate-950 text-slate-100 p-4 text-xs overflow-x-auto">{`GET /api/eos/metrics
Authorization: Bearer <COMMAND_CENTER_API_KEY>

{
  "as_of": "2026-12-14",
  "week_start": "2026-12-14",
  "metrics": [
    { "key": "high_intent_visitors", "value": 23161 },
    { "key": "purchase_inquiries", "value": 2666 },
    { "key": "first_proposal_closed_won", "value": 12 },
    { "key": "gross_profit_ytd", "value": 2342567 },
    { "key": "returning_referred_sqls", "value": 21 },
    { "key": "aged_inventory_180_plus", "value": 55 },
    { "key": "sales_ready_rate_pct", "value": 54.0 }
  ]
}`}</pre>
      </div>

      {/* Google Sheet Pre-wired Config + CSV Importer */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div>
          <h2 className="font-semibold text-slate-900">
            Google Sheet EOS Tracker Import (Pre-wired)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Default Sheet ID:{" "}
            <code className="bg-slate-100 px-1.5 py-0.5 rounded">
              {sheetId}
            </code>
            . Bind <code>GOOGLE_SERVICE_ACCOUNT_JSON</code> in App Secrets for
            1-click live sync, or paste a CSV export of any tab below right now:
          </p>
        </div>

        <form onSubmit={importCsv} className="space-y-3">
          <div className="flex items-center gap-3">
            <label className="text-xs font-semibold uppercase text-slate-500">
              Import into:
            </label>
            <select
              value={csvTarget}
              onChange={(e) =>
                setCsvTarget(
                  e.target.value as "scorecard" | "rocks" | "issues" | "todos",
                )
              }
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm bg-white"
            >
              <option value="scorecard">Weekly Scorecard</option>
              <option value="rocks">Quarterly Rocks</option>
              <option value="issues">IDS Issues</option>
              <option value="todos">7-Day To-Dos</option>
            </select>
          </div>
          <textarea
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            rows={4}
            placeholder="Paste CSV rows with header line (e.g. Metric,Owner,Goal,Unit,W1,W2...)..."
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
          />
          <button
            type="submit"
            disabled={busy === "csv" || !csvText.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
          >
            <Upload className="w-4 h-4" />
            {busy === "csv" ? "Importing..." : "Import CSV Rows"}
          </button>
        </form>
      </div>
    </div>
  );
}
