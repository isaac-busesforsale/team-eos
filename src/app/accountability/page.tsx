"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2, User } from "lucide-react";

interface Seat {
  id: number;
  parent_seat_id: number | null;
  title: string;
  owner_id: number | null;
  owner_name: string | null;
  roles: string[];
}

interface Member {
  id: number;
  name: string;
}

export default function AccountabilityPage() {
  const [seats, setSeats] = useState<Seat[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [title, setTitle] = useState("");
  const [parentId, setParentId] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [rolesText, setRolesText] = useState("");

  const load = async () => {
    const [sRes, mRes] = await Promise.all([
      fetch("/api/accountability"),
      fetch("/api/me"),
    ]);
    if (sRes.ok) setSeats((await sRes.json()).seats ?? []);
    if (mRes.ok) setMembers((await mRes.json()).teamMembers ?? []);
  };

  useEffect(() => {
    load();
  }, []);

  const addSeat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await fetch("/api/accountability", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title,
        parent_seat_id: parentId ? Number(parentId) : null,
        owner_id: ownerId ? Number(ownerId) : null,
        roles: rolesText
          .split("\n")
          .map((r) => r.trim())
          .filter(Boolean)
          .slice(0, 5),
      }),
    });
    setTitle("");
    setRolesText("");
    await load();
  };

  const removeSeat = async (id: number) => {
    await fetch(`/api/accountability?id=${id}`, { method: "DELETE" });
    await load();
  };

  const renderTree = (parentSeatId: number | null, depth = 0) => {
    const children = seats.filter((s) => s.parent_seat_id === parentSeatId);
    if (children.length === 0) return null;
    return (
      <div
        className={`grid gap-4 ${
          depth === 0
            ? "grid-cols-1"
            : children.length > 1
              ? "grid-cols-1 md:grid-cols-3"
              : "grid-cols-1"
        }`}
      >
        {children.map((seat) => (
          <div key={seat.id} className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                    Seat
                  </div>
                  <h3 className="font-bold text-slate-900 text-base">
                    {seat.title}
                  </h3>
                  <div className="flex items-center gap-1.5 text-sm text-slate-600 mt-1">
                    <User className="w-3.5 h-3.5 text-slate-400" />
                    {seat.owner_name || "Open Seat"}
                  </div>
                </div>
                <button
                  onClick={() => removeSeat(seat.id)}
                  className="p-1 text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              {seat.roles?.length > 0 && (
                <ul className="mt-3 pt-3 border-t border-slate-100 space-y-1 text-xs text-slate-600 list-disc pl-4">
                  {seat.roles.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              )}
            </div>
            <div className="pl-4 border-l-2 border-indigo-100">
              {renderTree(seat.id, depth + 1)}
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Accountability Chart
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Structure first, people second — every seat has one owner and up to 5 core accountabilities.
        </p>
      </div>

      <form
        onSubmit={addSeat}
        className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Seat title (e.g. Sales & Marketing)"
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <select
            value={parentId}
            onChange={(e) => setParentId(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white"
          >
            <option value="">Reports to (Top-level)</option>
            {seats.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
          <select
            value={ownerId}
            onChange={(e) => setOwnerId(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white"
          >
            <option value="">Seat Owner...</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex gap-3">
          <textarea
            value={rolesText}
            onChange={(e) => setRolesText(e.target.value)}
            rows={2}
            placeholder="Up to 5 core roles (one per line)..."
            className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 self-end"
          >
            <Plus className="w-4 h-4" /> Add Seat
          </button>
        </div>
      </form>

      {renderTree(null)}
    </div>
  );
}
