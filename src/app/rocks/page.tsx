"use client";

import { useEffect, useState } from "react";
import { CheckSquare, Plus, Square, Trash2 } from "lucide-react";

interface Milestone {
  text: string;
  done: boolean;
}

interface Rock {
  id: number;
  quarter: string;
  title: string;
  owner_id: number | null;
  owner_name: string | null;
  is_company_rock: boolean;
  status: "on_track" | "off_track" | "done";
  measurable_outcome: string;
  milestones: Milestone[];
  due_date: string;
}

interface Member {
  id: number;
  name: string;
}

export default function RocksPage() {
  const [rocks, setRocks] = useState<Rock[]>([]);
  const [quarters, setQuarters] = useState<string[]>([]);
  const [quarter, setQuarter] = useState("");
  const [members, setMembers] = useState<Member[]>([]);

  const [title, setTitle] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [outcome, setOutcome] = useState("");
  const [isCompany, setIsCompany] = useState(true);

  const load = async (q?: string) => {
    const query = q ? `?quarter=${encodeURIComponent(q)}` : "";
    const [rRes, mRes] = await Promise.all([
      fetch(`/api/rocks${query}`),
      fetch("/api/me"),
    ]);
    if (rRes.ok) {
      const d = await rRes.json();
      setRocks(d.rocks ?? []);
      setQuarters(d.quarters ?? []);
      setQuarter(d.quarter);
    }
    if (mRes.ok) {
      const d = await mRes.json();
      setMembers(d.teamMembers ?? []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const addRock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await fetch("/api/rocks", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        quarter,
        title,
        owner_id: ownerId ? Number(ownerId) : null,
        is_company_rock: isCompany,
        measurable_outcome: outcome,
      }),
    });
    setTitle("");
    setOutcome("");
    await load(quarter);
  };

  const updateStatus = async (id: number, status: Rock["status"]) => {
    await fetch("/api/rocks", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    await load(quarter);
  };

  const toggleMilestone = async (rock: Rock, idx: number) => {
    const next = (rock.milestones ?? []).map((m, i) =>
      i === idx ? { ...m, done: !m.done } : m,
    );
    await fetch("/api/rocks", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: rock.id, milestones: next }),
    });
    await load(quarter);
  };

  const removeRock = async (id: number) => {
    await fetch(`/api/rocks?id=${id}`, { method: "DELETE" });
    await load(quarter);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Quarterly Rocks</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Your team&apos;s 90-day priorities with clear owners, measurable outcomes, and milestones.
          </p>
        </div>
        <select
          value={quarter}
          onChange={(e) => load(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium"
        >
          {quarters.map((q) => (
            <option key={q} value={q}>
              {q}
            </option>
          ))}
        </select>
      </div>

      {/* Add Rock */}
      <form
        onSubmit={addRock}
        className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-center"
      >
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="New 90-day Rock title..."
          className="md:col-span-4 rounded-lg border border-slate-200 px-3 py-2 text-sm"
        />
        <input
          value={outcome}
          onChange={(e) => setOutcome(e.target.value)}
          placeholder="Measurable outcome..."
          className="md:col-span-4 rounded-lg border border-slate-200 px-3 py-2 text-sm"
        />
        <select
          value={ownerId}
          onChange={(e) => setOwnerId(e.target.value)}
          className="md:col-span-2 rounded-lg border border-slate-200 px-2.5 py-2 text-sm bg-white"
        >
          <option value="">Owner...</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <div className="md:col-span-2 flex items-center gap-2 justify-end">
          <label className="flex items-center gap-1 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={isCompany}
              onChange={(e) => setIsCompany(e.target.checked)}
            />
            Co.
          </label>
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700"
          >
            <Plus className="w-4 h-4" /> Add
          </button>
        </div>
      </form>

      {/* Rocks List */}
      <div className="space-y-3">
        {rocks.map((rock) => (
          <div
            key={rock.id}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  {rock.is_company_rock && (
                    <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-indigo-50 text-indigo-700">
                      Company Rock
                    </span>
                  )}
                  <h3 className="font-semibold text-slate-900">{rock.title}</h3>
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  Owner: <strong className="text-slate-700">{rock.owner_name || "Unassigned"}</strong>
                  {rock.measurable_outcome && ` • Outcome: ${rock.measurable_outcome}`}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {(["on_track", "off_track", "done"] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => updateStatus(rock.id, st)}
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-colors ${
                      rock.status === st
                        ? st === "on_track"
                          ? "bg-emerald-600 text-white"
                          : st === "off_track"
                            ? "bg-rose-600 text-white"
                            : "bg-indigo-600 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {st === "on_track"
                      ? "On Track"
                      : st === "off_track"
                        ? "Off Track"
                        : "Done"}
                  </button>
                ))}
                <button
                  onClick={() => removeRock(rock.id)}
                  className="p-1.5 text-slate-400 hover:text-rose-600"
                  title="Delete Rock"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {rock.milestones?.length > 0 && (
              <div className="pt-2 border-t border-slate-100 space-y-1.5">
                {rock.milestones.map((m, idx) => (
                  <button
                    key={idx}
                    onClick={() => toggleMilestone(rock, idx)}
                    className="flex items-center gap-2 text-sm text-left text-slate-700 hover:text-slate-900"
                  >
                    {m.done ? (
                      <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <span className={m.done ? "line-through text-slate-400" : ""}>
                      {m.text}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
