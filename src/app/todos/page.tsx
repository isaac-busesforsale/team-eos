"use client";

import { useEffect, useState } from "react";
import { CheckSquare, Plus, Square, Trash2 } from "lucide-react";

interface Todo {
  id: number;
  title: string;
  owner_id: number | null;
  owner_name: string | null;
  due_date: string;
  completed: boolean;
}

interface Member {
  id: number;
  name: string;
}

export default function TodosPage() {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [completionRate, setCompletionRate] = useState(100);
  const [members, setMembers] = useState<Member[]>([]);
  const [title, setTitle] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [dueDate, setDueDate] = useState(
    new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10),
  );

  const load = async () => {
    const [tRes, mRes] = await Promise.all([
      fetch("/api/todos"),
      fetch("/api/me"),
    ]);
    if (tRes.ok) {
      const d = await tRes.json();
      setTodos(d.todos ?? []);
      setCompletionRate(d.completionRate ?? 100);
    }
    if (mRes.ok) setMembers((await mRes.json()).teamMembers ?? []);
  };

  useEffect(() => {
    load();
  }, []);

  const addTodo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await fetch("/api/todos", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title,
        owner_id: ownerId ? Number(ownerId) : null,
        due_date: dueDate,
      }),
    });
    setTitle("");
    await load();
  };

  const toggle = async (todo: Todo) => {
    await fetch("/api/todos", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: todo.id, completed: !todo.completed }),
    });
    await load();
  };

  const updateTodoField = async (
    id: number,
    patch: Partial<{ title: string; owner_id: number | null; due_date: string }>,
  ) => {
    setTodos((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
    await fetch("/api/todos", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
  };

  const remove = async (id: number) => {
    await fetch(`/api/todos?id=${id}`, { method: "DELETE" });
    await load();
  };

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">7-Day To-Dos</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Action items created in L10s & IDS. EOS target completion rate is 90%+.
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 flex items-center gap-3">
          <div className="text-xs text-slate-500 font-medium">
            Completion Rate
          </div>
          <div
            className={`text-xl font-bold ${
              completionRate >= 90 ? "text-emerald-600" : "text-amber-600"
            }`}
          >
            {completionRate}%
          </div>
        </div>
      </div>

      <form
        onSubmit={addTodo}
        className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 md:grid-cols-12 gap-3"
      >
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="New 7-day To-Do..."
          className="md:col-span-6 rounded-lg border border-slate-200 px-3 py-2 text-sm"
        />
        <select
          value={ownerId}
          onChange={(e) => setOwnerId(e.target.value)}
          className="md:col-span-3 rounded-lg border border-slate-200 px-2.5 py-2 text-sm bg-white"
        >
          <option value="">Owner...</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          className="md:col-span-2 rounded-lg border border-slate-200 px-2.5 py-2 text-sm"
        />
        <button
          type="submit"
          className="md:col-span-1 inline-flex items-center justify-center rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700"
        >
          <Plus className="w-4 h-4" />
        </button>
      </form>

      <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
        {todos.map((t) => {
          const overdue = !t.completed && t.due_date && t.due_date < today;
          return (
            <div
              key={t.id}
              className="p-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/50"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <button
                  onClick={() => toggle(t)}
                  className="shrink-0"
                  title="Toggle completed"
                >
                  {t.completed ? (
                    <CheckSquare className="w-5 h-5 text-emerald-600" />
                  ) : (
                    <Square className="w-5 h-5 text-slate-400" />
                  )}
                </button>
                <input
                  defaultValue={t.title}
                  key={`todo-title-${t.id}-${t.title}`}
                  onBlur={(e) => {
                    const next = e.target.value.trim();
                    if (next && next !== t.title) {
                      updateTodoField(t.id, { title: next });
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                  }}
                  className={`text-sm font-medium bg-transparent hover:bg-slate-100/70 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-400 rounded px-1.5 py-0.5 flex-1 min-w-[200px] ${
                    t.completed
                      ? "line-through text-slate-400"
                      : "text-slate-900"
                  }`}
                />
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={t.owner_id ?? ""}
                  onChange={(e) =>
                    updateTodoField(t.id, {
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
                <input
                  type="date"
                  value={t.due_date || ""}
                  onChange={(e) =>
                    updateTodoField(t.id, { due_date: e.target.value })
                  }
                  className={`rounded-lg border px-2 py-1 text-xs bg-white ${
                    overdue
                      ? "border-rose-300 text-rose-700 font-semibold"
                      : "border-slate-200 text-slate-600"
                  }`}
                />
                <button
                  onClick={() => remove(t.id)}
                  className="p-1.5 text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
