"use client";

import { useEffect, useState } from "react";

interface Member {
  id: number;
  name: string;
  role_title: string;
}

interface Review {
  member_id: number;
  core_value_ratings: Record<string, string>;
  gets_it: boolean;
  wants_it: boolean;
  capacity: boolean;
}

const RATINGS = ["+", "+/-", "-"];

export default function PeopleAnalyzerPage() {
  const [quarter, setQuarter] = useState("");
  const [coreValues, setCoreValues] = useState<string[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [reviews, setReviews] = useState<Record<number, Review>>({});

  const load = async () => {
    const res = await fetch("/api/people");
    if (res.ok) {
      const d = await res.json();
      setQuarter(d.quarter);
      setCoreValues(d.coreValues ?? []);
      setMembers(d.members ?? []);
      const map: Record<number, Review> = {};
      for (const r of d.reviews ?? []) {
        map[r.member_id] = r;
      }
      setReviews(map);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const saveReview = async (memberId: number, updated: Review) => {
    setReviews((prev) => ({ ...prev, [memberId]: updated }));
    await fetch("/api/people", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...updated, member_id: memberId, quarter }),
    });
  };

  const getRev = (mId: number): Review =>
    reviews[mId] ?? {
      member_id: mId,
      core_value_ratings: {},
      gets_it: true,
      wants_it: true,
      capacity: true,
    };

  const cycleValue = (mId: number, valName: string) => {
    const cur = getRev(mId);
    const prev = cur.core_value_ratings?.[valName] ?? "+";
    const next = RATINGS[(RATINGS.indexOf(prev) + 1) % RATINGS.length];
    saveReview(mId, {
      ...cur,
      core_value_ratings: { ...cur.core_value_ratings, [valName]: next },
    });
  };

  const toggleGwc = (
    mId: number,
    field: "gets_it" | "wants_it" | "capacity",
  ) => {
    const cur = getRev(mId);
    saveReview(mId, { ...cur, [field]: !cur[field] });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          People Analyzer ({quarter})
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Right People (Core Values from your V/TO) + Right Seats (GWC: Gets It, Wants It, Capacity). Click any rating to cycle.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
              <th className="text-left p-3 font-semibold">Team Member</th>
              {coreValues.map((cv) => (
                <th key={cv} className="p-3 font-semibold text-center">
                  {cv}
                </th>
              ))}
              <th className="p-3 font-semibold text-center">G</th>
              <th className="p-3 font-semibold text-center">W</th>
              <th className="p-3 font-semibold text-center">C</th>
              <th className="p-3 font-semibold text-center">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {members.map((m) => {
              const rev = getRev(m.id);
              const vals = coreValues.map(
                (cv) => rev.core_value_ratings?.[cv] ?? "+",
              );
              const hasMinus = vals.includes("-");
              const gwcOk = rev.gets_it && rev.wants_it && rev.capacity;
              const rightFit = !hasMinus && gwcOk;
              return (
                <tr key={m.id}>
                  <td className="p-3">
                    <div className="font-medium text-slate-900">{m.name}</div>
                    <div className="text-xs text-slate-400">{m.role_title}</div>
                  </td>
                  {coreValues.map((cv) => {
                    const r = rev.core_value_ratings?.[cv] ?? "+";
                    return (
                      <td key={cv} className="p-2 text-center">
                        <button
                          onClick={() => cycleValue(m.id, cv)}
                          className={`w-10 py-1 rounded text-xs font-bold ${
                            r === "+"
                              ? "bg-emerald-50 text-emerald-700"
                              : r === "+/-"
                                ? "bg-amber-50 text-amber-700"
                                : "bg-rose-50 text-rose-700"
                          }`}
                        >
                          {r}
                        </button>
                      </td>
                    );
                  })}
                  {(["gets_it", "wants_it", "capacity"] as const).map((f) => (
                    <td key={f} className="p-2 text-center">
                      <button
                        onClick={() => toggleGwc(m.id, f)}
                        className={`w-8 py-1 rounded text-xs font-bold ${
                          rev[f]
                            ? "bg-indigo-50 text-indigo-700"
                            : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {rev[f] ? "Y" : "N"}
                      </button>
                    </td>
                  ))}
                  <td className="p-3 text-center">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                        rightFit
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {rightFit ? "Above Bar" : "Needs Coaching"}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
