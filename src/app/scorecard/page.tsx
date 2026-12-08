"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";

interface Metric {
  id: number;
  name: string;
  owner_id: number | null;
  owner_name: string | null;
  goal_operator: ">=" | "<=" | "=";
  goal_value: number;
  unit: string;
}

interface Entry {
  metric_id: number;
  week_start: string;
  value: number;
}

interface Member {
  id: number;
  name: string;
}

export default function ScorecardPage() {
  const [weeks, setWeeks] = useState<string[]>([]);
  const [metrics, setMetrics] = useState<Metric[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [members, setMembers] = useState<Member[]>([]);

  const [name, setName] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [op, setOp] = useState<">=" | "<=" | "=">(">=");
  const [goal, setGoal] = useState("");
  const [unit, setUnit] = useState("");

  const load = async () => {
    const [sRes, mRes] = await Promise.all([
      fetch("/api/scorecard"),
      fetch("/api/me"),
    ]);
    if (sRes.ok) {
      const d = await sRes.json();
      setWeeks(d.weeks ?? []);
      setMetrics(d.metrics ?? []);
      setEntries(d.entries ?? []);
    }
    if (mRes.ok) {
      const d = await mRes.json();
      setMembers(d.teamMembers ?? []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const entryMap = new Map(
    entries.map((e) => [`${e.metric_id}:${e.week_start}`, e.value]),
  );

  const isHit = (m: Metric, val: number) =>
    m.goal_operator === ">="
      ? val >= m.goal_value
      : m.goal_operator === "<="
        ? val <= m.goal_value
        : val === m.goal_value;

  const saveCell = async (metricId: number, weekStart: string, raw: string) => {
    if (raw.trim() === "") return;
    const num = Number(raw);
    if (Number.isNaN(num)) return;
    await fetch("/api/scorecard", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        type: "entry",
        metric_id: metricId,
        week_start: weekStart,
        value: num,
      }),
    });
    await load();
  };

  const addMetric = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await fetch("/api/scorecard", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        type: "metric",
        name,
        owner_id: ownerId ? Number(ownerId) : null,
        goal_operator: op,
        goal_value: Number(goal) || 0,
        unit,
      }),
    });
    setName("");
    setGoal("");
    setUnit("");
    await load();
  };

  const archiveMetric = async (id: number) => {
    await fetch(`/api/scorecard?id=${id}`, { method: "DELETE" });
    await load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Weekly Scorecard (13-Week Rolling)
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Track the 5–15 weekly measurables that predict business health. Click any cell to enter or update a weekly number.
        </p>
      </div>

      {/* Add Metric */}
      <form
        onSubmit={addMetric}
        className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 md:grid-cols-12 gap-3"
      >
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Measurable name (e.g. Qualified Demos)"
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
        <select
          value={op}
          onChange={(e) => setOp(e.target.value as ">=" | "<=" | "=")}
          className="md:col-span-1 rounded-lg border border-slate-200 px-2 py-2 text-sm bg-white"
        >
          <option value=">=">&ge;</option>
          <option value="<=">&le;</option>
          <option value="=">=</option>
        </select>
        <input
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          type="number"
          step="any"
          placeholder="Goal"
          className="md:col-span-2 rounded-lg border border-slate-200 px-3 py-2 text-sm"
        />
        <input
          value={unit}
          onChange={(e) => setUnit(e.target.value)}
          placeholder="Unit ($k, %)"
          className="md:col-span-2 rounded-lg border border-slate-200 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          className="md:col-span-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700"
        >
          <Plus className="w-4 h-4" />
        </button>
      </form>

      {/* 13-week Grid */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
              <th className="text-left p-3 font-semibold min-w-[200px] sticky left-0 bg-slate-50">
                Measurable
              </th>
              <th className="text-left p-3 font-semibold">Owner</th>
              <th className="text-left p-3 font-semibold">Goal</th>
              {weeks.map((w) => (
                <th key={w} className="p-2 font-semibold text-center min-w-[66px]">
                  {w.slice(5)}
                </th>
              ))}
              <th className="p-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {metrics.map((m) => (
              <tr key={m.id} className="hover:bg-slate-50/50">
                <td className="p-3 font-medium text-slate-900 sticky left-0 bg-white">
                  {m.name}
                </td>
                <td className="p-3 text-slate-600 whitespace-nowrap">
                  {m.owner_name || "—"}
                </td>
                <td className="p-3 text-slate-700 font-semibold whitespace-nowrap">
                  {m.goal_operator} {m.goal_value} {m.unit}
                </td>
                {weeks.map((w) => {
                  const val = entryMap.get(`${m.id}:${w}`);
                  const hit = val !== undefined ? isHit(m, val) : null;
                  return (
                    <td key={w} className="p-1 text-center">
                      <input
                        defaultValue={val ?? ""}
                        onBlur={(e) => saveCell(m.id, w, e.target.value)}
                        className={`w-14 text-center rounded px-1 py-1 font-medium border focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                          hit === true
                            ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                            : hit === false
                              ? "bg-rose-50 border-rose-200 text-rose-800"
                              : "bg-white border-slate-200 text-slate-700"
                        }`}
                      />
                    </td>
                  );
                })}
                <td className="p-2 text-right">
                  <button
                    onClick={() => archiveMetric(m.id)}
                    className="p-1 text-slate-400 hover:text-rose-600"
                    title="Archive measurable"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
