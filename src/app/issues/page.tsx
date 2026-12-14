"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Plus, Trash2 } from "lucide-react";

interface Issue {
  id: number;
  title: string;
  description: string;
  scope: "short_term" | "long_term";
  priority_rank: number;
  owner_id: number | null;
  owner_name: string | null;
  status: "open" | "solved";
  resolution_notes: string;
  source: string;
}

interface Member {
  id: number;
  name: string;
}

export default function IssuesPage() {
  const [scope, setScope] = useState<"short_term" | "long_term">("short_term");
  const [issues, setIssues] = useState<Issue[]>([]);
  const [members, setMembers] = useState<Member[]>([]);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [ownerId, setOwnerId] = useState("");

  const [solvingId, setSolvingId] = useState<number | null>(null);
  const [resolution, setResolution] = useState("");
  const [todoTitle, setTodoTitle] = useState("");

  const load = async (s = scope) => {
    const [iRes, mRes] = await Promise.all([
      fetch(`/api/issues?scope=${s}`),
      fetch("/api/me"),
    ]);
    if (iRes.ok) setIssues((await iRes.json()).issues ?? []);
    if (mRes.ok) setMembers((await mRes.json()).teamMembers ?? []);
  };

  useEffect(() => {
    load(scope);
  }, [scope]);

  const addIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await fetch("/api/issues", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title,
        description,
        scope,
        owner_id: ownerId ? Number(ownerId) : null,
      }),
    });
    setTitle("");
    setDescription("");
    await load(scope);
  };

  const setPriority = async (id: number, rank: number) => {
    await fetch("/api/issues", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, priority_rank: rank }),
    });
    await load(scope);
  };

  const updateIssueField = async (
    id: number,
    patch: Partial<{ title: string; description: string; owner_id: number | null }>,
  ) => {
    setIssues((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
    await fetch("/api/issues", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
  };

  const solveIssue = async (issue: Issue) => {
    await fetch("/api/issues", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        id: issue.id,
        status: "solved",
        resolution_notes: resolution,
        createTodo: todoTitle.trim()
          ? { title: todoTitle.trim(), owner_id: issue.owner_id }
          : undefined,
      }),
    });
    setSolvingId(null);
    setResolution("");
    setTodoTitle("");
    await load(scope);
  };

  const remove = async (id: number) => {
    await fetch(`/api/issues?id=${id}`, { method: "DELETE" });
    await load(scope);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            IDS — Issues List
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Identify the root cause, Discuss openly, and Solve permanently into 7-day To-Dos.
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
          {(["short_term", "long_term"] as const).map((s) => (
            <button
              key={s}
              onClick={() => setScope(s)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
                scope === s
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {s === "short_term" ? "Short-Term (L10)" : "Long-Term (V/TO)"}
            </button>
          ))}
        </div>
      </div>

      <form
        onSubmit={addIssue}
        className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 md:grid-cols-12 gap-3"
      >
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Add an issue to IDS..."
          className="md:col-span-5 rounded-lg border border-slate-200 px-3 py-2 text-sm"
        />
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Context / root cause notes..."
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
        <button
          type="submit"
          className="md:col-span-1 inline-flex items-center justify-center rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700"
        >
          <Plus className="w-4 h-4" />
        </button>
      </form>

      <div className="space-y-3">
        {issues.map((issue) => (
          <div
            key={issue.id}
            className={`rounded-xl border bg-white p-5 space-y-3 ${
              issue.status === "solved"
                ? "border-slate-200 opacity-65"
                : issue.priority_rank <= 3
                  ? "border-amber-300"
                  : "border-slate-200"
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex-1 min-w-[260px] space-y-1.5">
                <div className="flex items-center gap-2">
                  {issue.priority_rank <= 3 && issue.status === "open" && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 shrink-0">
                      Top #{issue.priority_rank}
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded text-[11px] bg-slate-100 text-slate-600 uppercase font-medium shrink-0">
                    {issue.source}
                  </span>
                  <input
                    defaultValue={issue.title}
                    key={`title-${issue.id}-${issue.title}`}
                    onBlur={(e) => {
                      const next = e.target.value.trim();
                      if (next && next !== issue.title) {
                        updateIssueField(issue.id, { title: next });
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                    }}
                    className="font-semibold text-slate-900 bg-transparent hover:bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-400 rounded px-1.5 py-0.5 w-full"
                  />
                </div>
                <input
                  defaultValue={issue.description}
                  key={`desc-${issue.id}-${issue.description}`}
                  placeholder="Click to add dated notes / context..."
                  onBlur={(e) => {
                    const next = e.target.value;
                    if (next !== issue.description) {
                      updateIssueField(issue.id, { description: next });
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                  }}
                  className="text-sm text-slate-600 bg-transparent hover:bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-400 rounded px-1.5 py-0.5 w-full"
                />
                {issue.resolution_notes && (
                  <p className="text-xs text-emerald-700 px-1.5">
                    Solved: {issue.resolution_notes}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <select
                  value={issue.owner_id ?? ""}
                  onChange={(e) =>
                    updateIssueField(issue.id, {
                      owner_id: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className="rounded-lg border border-slate-200 px-2 py-1 text-xs bg-white text-slate-700"
                >
                  <option value="">Unassigned</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
                {issue.status === "open" && (
                  <>
                    {[1, 2, 3].map((r) => (
                      <button
                        key={r}
                        onClick={() => setPriority(issue.id, r)}
                        className={`w-6 h-6 rounded text-xs font-bold ${
                          issue.priority_rank === r
                            ? "bg-amber-500 text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                        title={`Rank #${r}`}
                      >
                        {r}
                      </button>
                    ))}
                    <button
                      onClick={() =>
                        setSolvingId(solvingId === issue.id ? null : issue.id)
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold hover:bg-emerald-100"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Solve (IDS)
                    </button>
                  </>
                )}
                <button
                  onClick={() => remove(issue.id)}
                  className="p-1.5 text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {solvingId === issue.id && (
              <div className="pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-12 gap-2.5">
                <input
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value)}
                  placeholder="Decision / root-cause resolution..."
                  className="md:col-span-5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                />
                <input
                  value={todoTitle}
                  onChange={(e) => setTodoTitle(e.target.value)}
                  placeholder="Optional 7-day To-Do to create..."
                  className="md:col-span-5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                />
                <button
                  onClick={() => solveIssue(issue)}
                  className="md:col-span-2 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                >
                  Solve & Save
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
