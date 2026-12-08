"use client";

import { useEffect, useState } from "react";
import { ClipboardCheck } from "lucide-react";

interface Question {
  id: number;
  component: string;
  text: string;
}

interface Checkup {
  id: number;
  taken_at: string;
  taken_by: string;
  total_score: number;
  component_scores: Record<string, number>;
}

export default function CheckupPage() {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [checkups, setCheckups] = useState<Checkup[]>([]);
  const [answers, setAnswers] = useState<number[]>(Array(20).fill(4));
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    const res = await fetch("/api/checkup");
    if (res.ok) {
      const d = await res.json();
      setQuestions(d.questions ?? []);
      setCheckups(d.checkups ?? []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const submit = async () => {
    setSubmitting(true);
    await fetch("/api/checkup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ answers }),
    });
    await load();
    setSubmitting(false);
  };

  const liveTotal = answers.reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Organizational Checkup
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Rate each of the 20 EOS statements from 1 (Weak) to 5 (Strong). Strong EOS companies score 80+.
          </p>
        </div>
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-right">
          <div className="text-[11px] font-semibold uppercase text-indigo-600">
            Draft Score
          </div>
          <div className="text-2xl font-bold text-indigo-900">
            {liveTotal} / 100
          </div>
        </div>
      </div>

      {checkups.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900 mb-3">
            Latest Snapshot ({checkups[0].taken_at} — {checkups[0].total_score}/100)
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {Object.entries(checkups[0].component_scores ?? {}).map(([k, v]) => (
              <div
                key={k}
                className="rounded-lg bg-slate-50 border border-slate-100 p-3 text-center"
              >
                <div className="text-xs font-semibold text-slate-500">{k}</div>
                <div className="text-xl font-bold text-slate-900 mt-1">
                  {v}%
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
        {questions.map((q, idx) => (
          <div
            key={q.id}
            className="p-4 flex flex-wrap items-center justify-between gap-4"
          >
            <div className="max-w-2xl">
              <span className="text-[11px] font-semibold uppercase text-indigo-600 mr-2">
                {q.component}
              </span>
              <span className="text-sm text-slate-800">
                {q.id}. {q.text}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((score) => (
                <button
                  key={score}
                  onClick={() => {
                    const next = [...answers];
                    next[idx] = score;
                    setAnswers(next);
                  }}
                  className={`w-8 h-8 rounded-lg text-xs font-bold transition-colors ${
                    answers[idx] === score
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {score}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="flex justify-end">
        <button
          onClick={submit}
          disabled={submitting}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50"
        >
          <ClipboardCheck className="w-4 h-4" />
          {submitting ? "Saving Checkup..." : "Save Organizational Checkup"}
        </button>
      </div>
    </div>
  );
}
