"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Database,
  Inbox,
  Mountain,
  RefreshCw,
  Sparkles,
  Table2,
  Workflow,
} from "lucide-react";

interface DashboardData {
  quarter: string;
  latestWeek: string;
  isEmpty: boolean;
  vto: {
    company_name: string;
    ten_year_target: string;
    core_focus_purpose: string;
  } | null;
  summary: {
    rocksTotal: number;
    rocksHealthy: number;
    rocksOffTrack: number;
    scorecardTotal: number;
    scorecardLogged: number;
    scorecardHits: number;
    scorecardHitRate: number;
    openShortTermIssues: number;
    openLongTermIssues: number;
    todosTotal: number;
    todosCompleted: number;
    todoCompletionRate: number;
    latestCheckup: { taken_at: string; total_score: number } | null;
    latestMeeting: { meeting_date: string; avg_rating: number | null } | null;
    pendingSignalsCount: number;
    latestBrief: { id: number; week_start: string; ai_provider: string } | null;
    avgFbaScore: number;
  };
  offTrackRocks: Array<{ id: number; title: string; owner_name: string | null }>;
  topIssues: Array<{ id: number; title: string; priority_rank: number }>;
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncBanner, setSyncBanner] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const res = await fetch("/api/dashboard");
    if (res.ok) setData(await res.json());
    setLoading(false);
  };

  const runSyncAll = async (staleOnly: boolean) => {
    setSyncing(true);
    try {
      const res = await fetch("/api/sync-all", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ staleOnly }),
      });
      if (res.ok) {
        const d = (await res.json()) as {
          configuredCount: number;
          syncedCount: number;
          errorCount: number;
          results: Array<{ label: string; status: string; message: string }>;
        };
        if (d.syncedCount > 0) {
          const summary = d.results
            .filter((r) => r.status === "ok")
            .map((r) => `${r.label}: ${r.message}`)
            .join(" · ");
          setSyncBanner(summary);
          await load();
        } else if (!staleOnly) {
          if (d.configuredCount === 0) {
            setSyncBanner("No pull connectors configured yet. Add secrets in Integrations.");
          } else if (d.errorCount > 0) {
            const errs = d.results
              .filter((r) => r.status === "error")
              .map((r) => `${r.label}: ${r.message}`)
              .join(" · ");
            setSyncBanner(errs);
          } else {
            setSyncBanner("All connected sources are already up to date.");
          }
        }
      }
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    load().then(() => {
      runSyncAll(true);
    });
  }, []);

  const handleSeed = async () => {
    setSeeding(true);
    await fetch("/api/seed", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "seed" }),
    });
    await load();
    setSeeding(false);
  };

  if (loading || !data) {
    return <div className="text-sm text-slate-500">Loading EOS Dashboard...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
            {data.quarter} • Week of {data.latestWeek}
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mt-0.5">
            {data.vto?.company_name || "Team EOS Dashboard"}
          </h1>
          {data.vto?.core_focus_purpose && (
            <p className="text-sm text-slate-500 mt-1">
              Core Focus: {data.vto.core_focus_purpose}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => runSyncAll(false)}
            disabled={syncing}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 text-slate-500 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Syncing..." : "Sync All"}
          </button>
          <Link
            href="/inbox"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Inbox className="w-4 h-4 text-slate-500" />
            Drop Meeting Notes
          </Link>
          <Link
            href="/l10"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 shadow-sm"
          >
            <Sparkles className="w-4 h-4" />
            Prepare L10 Brief
          </Link>
        </div>
      </div>

      {syncBanner && (
        <div className="rounded-lg bg-indigo-50 border border-indigo-200 px-4 py-2.5 text-xs text-indigo-900 font-medium flex items-center justify-between gap-2">
          <span>{syncBanner}</span>
          <button
            onClick={() => setSyncBanner(null)}
            className="text-indigo-500 hover:text-indigo-800 text-xs font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      {data.isEmpty && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-semibold text-indigo-950">
              Your EOS workspace is empty
            </h2>
            <p className="text-sm text-indigo-800 mt-1">
              Load the BusesForSale.com tracker: Scorecard, Rocks, Issues, To-Dos, and the Accountability Chart.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleSeed}
              disabled={seeding}
              className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
            >
              {seeding ? "Loading..." : "Load BusesForSale tracker"}
            </button>
            <Link
              href="/integrations"
              className="px-4 py-2 rounded-lg bg-white border border-indigo-200 text-indigo-700 text-sm font-medium hover:bg-indigo-50"
            >
              Connect Google Sheet
            </Link>
          </div>
        </div>
      )}

      {/* Six Key Components Health Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <Link
          href="/rocks"
          className="rounded-xl border border-slate-200 bg-white p-5 hover:border-indigo-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Traction • Rocks ({data.quarter})</span>
            <Mountain className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">
              {data.summary.rocksHealthy}/{data.summary.rocksTotal}
            </span>
            <span className="text-xs text-slate-500">on track / done</span>
          </div>
          <div className="mt-2 text-xs">
            {data.summary.rocksOffTrack > 0 ? (
              <span className="text-rose-600 font-medium">
                {data.summary.rocksOffTrack} off-track rock(s) need IDS
              </span>
            ) : (
              <span className="text-emerald-600 font-medium">All rocks healthy</span>
            )}
          </div>
        </Link>

        <Link
          href="/scorecard"
          className="rounded-xl border border-slate-200 bg-white p-5 hover:border-indigo-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Data • Weekly Scorecard</span>
            <Table2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">
              {data.summary.scorecardHitRate}%
            </span>
            <span className="text-xs text-slate-500">
              ({data.summary.scorecardHits}/{data.summary.scorecardLogged} hit goal)
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            {data.summary.scorecardTotal} active weekly measurables
          </div>
        </Link>

        <Link
          href="/todos"
          className="rounded-xl border border-slate-200 bg-white p-5 hover:border-indigo-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Accountability • To-Dos</span>
            <CheckCircle2 className="w-4 h-4 text-sky-500" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">
              {data.summary.todoCompletionRate}%
            </span>
            <span className="text-xs text-slate-500">target ≥ 90%</span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            {data.summary.todosCompleted}/{data.summary.todosTotal} completed
          </div>
        </Link>

        <Link
          href="/issues"
          className="rounded-xl border border-slate-200 bg-white p-5 hover:border-indigo-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Issues • IDS List</span>
            <AlertTriangle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">
              {data.summary.openShortTermIssues}
            </span>
            <span className="text-xs text-slate-500">short-term open</span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            + {data.summary.openLongTermIssues} long-term V/TO issue(s)
          </div>
        </Link>

        <Link
          href="/checkup"
          className="rounded-xl border border-slate-200 bg-white p-5 hover:border-indigo-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Health • Org Checkup</span>
            <ClipboardCheck className="w-4 h-4 text-violet-500" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">
              {data.summary.latestCheckup
                ? `${data.summary.latestCheckup.total_score}`
                : "—"}
            </span>
            <span className="text-xs text-slate-500">/ 100</span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            {data.summary.latestCheckup
              ? `Last taken ${data.summary.latestCheckup.taken_at}`
              : "Take your 20-question EOS baseline"}
          </div>
        </Link>

        <Link
          href="/inbox"
          className="rounded-xl border border-slate-200 bg-white p-5 hover:border-indigo-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>AI Signals • Granola / Slack / Email</span>
            <Inbox className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">
              {data.summary.pendingSignalsCount}
            </span>
            <span className="text-xs text-slate-500">pending review</span>
          </div>
          <div className="mt-2 text-xs text-indigo-600 font-medium flex items-center gap-1">
            Review extracted Issues & To-Dos <ArrowRight className="w-3 h-3" />
          </div>
        </Link>
      </div>

      {/* Bottom Action Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-slate-900">
              Top Short-Term Issues for Next L10
            </h2>
            <Link
              href="/issues"
              className="text-xs font-medium text-indigo-600 hover:underline"
            >
              Open IDS
            </Link>
          </div>
          {data.topIssues.length === 0 ? (
            <p className="text-sm text-slate-400">No open short-term issues.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.topIssues.map((issue, idx) => (
                <li
                  key={issue.id}
                  className="py-2.5 flex items-center justify-between gap-3 text-sm"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className="w-5 h-5 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <span className="truncate text-slate-800">{issue.title}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-slate-900">
              Off-Track Rocks & Process Health
            </h2>
            <Link
              href="/processes"
              className="text-xs font-medium text-indigo-600 hover:underline flex items-center gap-1"
            >
              <Workflow className="w-3.5 h-3.5" /> FBA Avg: {data.summary.avgFbaScore}%
            </Link>
          </div>
          {data.offTrackRocks.length === 0 ? (
            <p className="text-sm text-emerald-700 bg-emerald-50 rounded-lg p-3">
              Every quarterly Rock is currently On Track or Done.
            </p>
          ) : (
            <ul className="space-y-2">
              {data.offTrackRocks.map((r) => (
                <li
                  key={r.id}
                  className="p-3 rounded-lg bg-rose-50 border border-rose-100 flex items-center justify-between gap-3 text-sm"
                >
                  <span className="font-medium text-rose-900">{r.title}</span>
                  <span className="text-xs text-rose-700 shrink-0">
                    {r.owner_name || "Unassigned"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
