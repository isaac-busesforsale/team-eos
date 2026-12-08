"use client";

import { useEffect, useState } from "react";
import { ExternalLink, Plus, Trash2 } from "lucide-react";

interface ProcessRow {
  id: number;
  name: string;
  owner_id: number | null;
  owner_name: string | null;
  description: string;
  steps: string[];
  fba_score: number;
  notion_url: string;
}

interface Member {
  id: number;
  name: string;
}

export default function ProcessesPage() {
  const [processes, setProcesses] = useState<ProcessRow[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [name, setName] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [fba, setFba] = useState(80);
  const [stepsText, setStepsText] = useState("");

  const load = async () => {
    const [pRes, mRes] = await Promise.all([
      fetch("/api/processes"),
      fetch("/api/me"),
    ]);
    if (pRes.ok) setProcesses((await pRes.json()).processes ?? []);
    if (mRes.ok) setMembers((await mRes.json()).teamMembers ?? []);
  };

  useEffect(() => {
    load();
  }, []);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await fetch("/api/processes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name,
        owner_id: ownerId ? Number(ownerId) : null,
        fba_score: fba,
        steps: stepsText
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
      }),
    });
    setName("");
    setStepsText("");
    await load();
  };

  const updateFba = async (id: number, fba_score: number) => {
    await fetch("/api/processes", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, fba_score }),
    });
    await load();
  };

  const remove = async (id: number) => {
    await fetch(`/api/processes?id=${id}`, { method: "DELETE" });
    await load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Core Processes</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Document your 20/80 core business processes and track Followed-By-All (FBA) scores.
        </p>
      </div>

      <form
        onSubmit={add}
        className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Process name (e.g. Customer Onboarding)"
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <select
            value={ownerId}
            onChange={(e) => setOwnerId(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white"
          >
            <option value="">Owner...</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-500">FBA %:</label>
            <input
              type="number"
              min={0}
              max={100}
              value={fba}
              onChange={(e) => setFba(Number(e.target.value))}
              className="w-24 rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </div>
        <div className="flex gap-3">
          <textarea
            value={stepsText}
            onChange={(e) => setStepsText(e.target.value)}
            rows={2}
            placeholder="Core steps (one per line)..."
            className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 self-end"
          >
            <Plus className="w-4 h-4" /> Add
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {processes.map((p) => (
          <div
            key={p.id}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-semibold text-slate-900">{p.name}</h3>
                <div className="text-xs text-slate-500">
                  Owner: {p.owner_name || "Unassigned"}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {p.notion_url && p.notion_url.startsWith("https://") && (
                  <a
                    href={p.notion_url}
                    target="_blank"
                    rel="noreferrer"
                    className="p-1 text-slate-400 hover:text-indigo-600"
                    title="Open in Notion"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>
                )}
                <button
                  onClick={() => remove(p.id)}
                  className="p-1 text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {p.steps?.length > 0 && (
              <ol className="list-decimal pl-5 space-y-1 text-sm text-slate-700">
                {p.steps.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>
            )}

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
              <span className="text-xs font-semibold text-slate-500">
                Followed By All (FBA): {p.fba_score}%
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={p.fba_score}
                onChange={(e) => updateFba(p.id, Number(e.target.value))}
                className="w-36 accent-indigo-600"
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
