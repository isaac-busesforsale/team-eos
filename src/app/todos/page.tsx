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
              className="p-4 flex items-center justify-between gap-4 hover:bg-slate-50/50"
            >
              <button
                onClick={() => toggle(t)}
                className="flex items-center gap-3 text-left min-w-0 flex-1"
              >
                {t.completed ? (
                  <CheckSquare className="w-5 h-5 text-emerald-600 shrink-0" />
                ) : (
                  <Square className="w-5 h-5 text-slate-400 shrink-0" />
                )}
                <div className="min-w-0">
                  <div
                    className={`text-sm font-medium ${
                      t.completed
                        ? "line-through text-slate-400"
                        : "text-slate-900"
                    }`}
                  >
                    {t.title}
                  </div>
                  <div className="text-xs text-slate-500">
                    {t.owner_name || "Unassigned"} • Due {t.due_date || "—"}
                    {overdue && (
                      <span className="ml-2 text-rose-600 font-semibold">
                        Overdue
                      </span>
                    )}
                  </div>
                </div>
              </button>
              <button
                onClick={() => remove(t.id)}
                className="p-1.5 text-slate-400 hover:text-rose-600"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
