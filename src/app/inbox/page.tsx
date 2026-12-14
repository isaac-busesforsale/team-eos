"use client";

import { useEffect, useState } from "react";
import { Check, Inbox, Plus, Sparkles, Archive } from "lucide-react";

interface ExtractedItem {
  type: "issue" | "todo" | "headline" | "rock_update";
  title: string;
  owner?: string;
  scope?: "short_term" | "long_term";
}

interface Signal {
  id: number;
  source: string;
  title: string;
  raw_content: string;
  author: string;
  occurred_at: string;
  extracted_items: ExtractedItem[];
  status: string;
}

export default function InboxPage() {
  const [signals, setSignals] = useState<Signal[]>([]);
  const [source, setSource] = useState("granola");
  const [title, setTitle] = useState("");
  const [rawContent, setRawContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = async () => {
    const res = await fetch("/api/inbox");
    if (res.ok) {
      const d = await res.json();
      setSignals(d.signals ?? []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const ingest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawContent.trim()) return;
    setSubmitting(true);
    await fetch("/api/inbox", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        source,
        title: title || `${source} notes`,
        raw_content: rawContent,
      }),
    });
    setTitle("");
    setRawContent("");
    await load();
    setSubmitting(false);
  };

  const promote = async (signalId: number, item: ExtractedItem) => {
    const res = await fetch("/api/inbox", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: signalId, promoteItem: item }),
    });
    if (res.ok) {
      setFeedback(`Added "${item.title}" to live ${item.type === "todo" ? "To-Dos" : "IDS Issues"}.`);
      setTimeout(() => setFeedback(null), 4000);
    }
  };

  const promoteAll = async (sig: Signal) => {
    const promotable = (sig.extracted_items ?? []).filter(
      (i) => i.type === "issue" || i.type === "todo",
    );
    for (const item of promotable) {
      await fetch("/api/inbox", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: sig.id, promoteItem: item }),
      });
    }
    await fetch("/api/inbox", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: sig.id, status: "reviewed" }),
    });
    setFeedback(`Promoted ${promotable.length} item(s) to Issues & To-Dos and marked reviewed.`);
    setTimeout(() => setFeedback(null), 5000);
    await load();
  };

  const setStatus = async (signalId: number, status: "reviewed" | "archived") => {
    await fetch("/api/inbox", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: signalId, status }),
    });
    await load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          AI Signal Ingestion Inbox
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Paste Granola call notes, Slack threads, or emails — or sync them automatically — and promote AI-extracted Issues and To-Dos with one click.
        </p>
      </div>

      {feedback && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-sm text-emerald-800 font-medium">
          {feedback}
        </div>
      )}

      {/* Quick Ingest Form */}
      <form
        onSubmit={ingest}
        className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
      >
        <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
          <Sparkles className="w-4 h-4 text-indigo-600" />
          Ingest Granola Call Notes / Slack Thread / Email
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={source}
            onChange={(e) => setSource(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white"
          >
            <option value="granola">Granola Call</option>
            <option value="slack">Slack Thread</option>
            <option value="email">Email</option>
            <option value="manual">Meeting Notes</option>
          </select>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title (e.g. Customer Call — Acme Corp)"
            className="sm:col-span-2 rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
        </div>
        <textarea
          value={rawContent}
          onChange={(e) => setRawContent(e.target.value)}
          rows={4}
          placeholder="Paste Granola summary, transcript, Slack thread, or email here..."
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting || !rawContent.trim()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            {submitting ? "Extracting EOS Items..." : "Extract Issues, To-Dos & Headlines"}
          </button>
        </div>
      </form>

      {/* Signals List */}
      <div className="space-y-4">
        {signals.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-400">
            <Inbox className="w-8 h-8 mx-auto mb-2 text-slate-300" />
            No signals yet. Paste a Granola call note above or sync Slack/Email from Integrations.
          </div>
        ) : (
          signals.map((sig) => (
            <div
              key={sig.id}
              className={`rounded-xl border bg-white p-5 space-y-3 ${
                sig.status === "pending"
                  ? "border-indigo-200 shadow-sm"
                  : "border-slate-200 opacity-75"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase bg-slate-100 text-slate-700">
                      {sig.source}
                    </span>
                    <span className="font-semibold text-slate-900">
                      {sig.title}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                        sig.status === "pending"
                          ? "bg-amber-50 text-amber-700"
                          : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {sig.status}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {sig.author} • {new Date(sig.occurred_at).toLocaleString()}
                  </div>
                </div>
                {sig.status === "pending" && (
                  <div className="flex items-center gap-2">
                    {(sig.extracted_items ?? []).some(
                      (i) => i.type === "issue" || i.type === "todo",
                    ) && (
                      <button
                        onClick={() => promoteAll(sig)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 text-xs font-semibold text-white hover:bg-indigo-700"
                      >
                        <Sparkles className="w-3.5 h-3.5" /> Approve All
                      </button>
                    )}
                    <button
                      onClick={() => setStatus(sig.id, "reviewed")}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Check className="w-3.5 h-3.5" /> Mark Reviewed
                    </button>
                    <button
                      onClick={() => setStatus(sig.id, "archived")}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-medium text-slate-500 hover:bg-slate-50"
                    >
                      <Archive className="w-3.5 h-3.5" /> Archive
                    </button>
                  </div>
                )}
              </div>

              <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-lg whitespace-pre-wrap">
                {sig.raw_content}
              </p>

              {sig.extracted_items?.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold uppercase text-slate-500">
                    AI-Extracted EOS Items
                  </div>
                  {sig.extracted_items.map((item, idx) => (
                    <div
                      key={idx}
                      className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-200 text-sm"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold uppercase ${
                            item.type === "issue"
                              ? "bg-amber-100 text-amber-800"
                              : item.type === "todo"
                                ? "bg-sky-100 text-sky-800"
                                : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {item.type}
                        </span>
                        <span className="text-slate-800">{item.title}</span>
                      </div>
                      {(item.type === "issue" || item.type === "todo") && (
                        <button
                          onClick={() => promote(sig.id, item)}
                          className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100 shrink-0"
                        >
                          + Promote to {item.type === "todo" ? "To-Dos" : "IDS"}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
