"use client";

import { useEffect, useState } from "react";
import {
  Clock,
  Play,
  Pause,
  RotateCcw,
  Send,
  Sparkles,
  CheckCircle2,
} from "lucide-react";

interface Brief {
  id: number;
  week_start: string;
  brief_markdown: string;
  ai_provider: string;
  suggested_issues: Array<{ title: string; reason: string }>;
  created_at: string;
}

interface Meeting {
  id: number;
  meeting_date: string;
  facilitator_name: string | null;
  segue_notes: string;
  headlines: string;
  avg_rating: number | null;
  status: string;
}

const AGENDA_STEPS = [
  { id: "segue", label: "1. Segue", minutes: 5, hint: "Personal & professional good news." },
  { id: "scorecard", label: "2. Scorecard", minutes: 5, hint: "Review weekly measurables; drop misses to IDS." },
  { id: "rocks", label: "3. Rock Review", minutes: 5, hint: "On Track / Off Track; drop off-track Rocks to IDS." },
  { id: "headlines", label: "4. Headlines", minutes: 5, hint: "Customer & employee good/bad news." },
  { id: "todos", label: "5. To-Do List", minutes: 5, hint: "Review 7-day To-Dos (target >= 90%)." },
  { id: "ids", label: "6. IDS", minutes: 60, hint: "Identify, Discuss, Solve top 3 issues." },
  { id: "conclude", label: "7. Conclude", minutes: 5, hint: "Recap To-Dos, cascading messages, rate meeting 1–10." },
];

export default function L10Page() {
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [generating, setGenerating] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(AGENDA_STEPS[0].minutes * 60);
  const [running, setRunning] = useState(false);

  const [segueNotes, setSegueNotes] = useState("");
  const [headlines, setHeadlines] = useState("");
  const [rating, setRating] = useState(9);
  const [saving, setSaving] = useState(false);
  const [slackStatus, setSlackStatus] = useState<string | null>(null);

  const load = async () => {
    const res = await fetch("/api/l10");
    if (res.ok) {
      const d = await res.json();
      setMeetings(d.meetings ?? []);
      setBrief(d.latestBrief ?? null);
    }
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [running]);

  const selectStep = (idx: number) => {
    setStepIdx(idx);
    setRunning(false);
    setSecondsLeft(AGENDA_STEPS[idx].minutes * 60);
  };

  const generatePrep = async () => {
    setGenerating(true);
    const res = await fetch("/api/l10", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "generate_prep" }),
    });
    if (res.ok) {
      const d = await res.json();
      setBrief(d.brief);
    }
    setGenerating(false);
  };

  const saveMeeting = async () => {
    setSaving(true);
    await fetch("/api/l10", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        action: "save_meeting",
        segue_notes: segueNotes,
        headlines,
        rating_scores: [{ member: "Team Average", score: rating }],
        status: "completed",
      }),
    });
    setSegueNotes("");
    setHeadlines("");
    await load();
    setSaving(false);
  };

  const postToSlack = async () => {
    const recap = [
      `*Weekly L10 Meeting Recap (${new Date().toISOString().slice(0, 10)})*`,
      `• *Rating*: ${rating}/10`,
      segueNotes ? `• *Segue*: ${segueNotes}` : "",
      headlines ? `• *Headlines*: ${headlines}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    const res = await fetch("/api/l10", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "post_slack", recap_text: recap }),
    });
    const d = await res.json();
    setSlackStatus(d.message || "Done");
  };

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Level 10 Meetings & AI Prep
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Auto-generate your weekly executive brief from Rocks, Scorecard, Granola, Slack & Email, then run your 90-minute L10.
          </p>
        </div>
        <button
          onClick={generatePrep}
          disabled={generating}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 shadow-sm"
        >
          <Sparkles className="w-4 h-4" />
          {generating ? "Generating L10 Brief..." : "Generate AI L10 Prep Brief"}
        </button>
      </div>

      {/* AI L10 Prep Brief Card */}
      <div className="rounded-xl border border-indigo-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-600" />
            <h2 className="font-semibold text-slate-900">
              AI L10 Prep Brief
            </h2>
          </div>
          {brief && (
            <span className="text-xs px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 font-medium">
              Week of {brief.week_start} • {brief.ai_provider}
            </span>
          )}
        </div>
        {brief ? (
          <div className="space-y-4">
            <pre className="whitespace-pre-wrap font-sans text-sm text-slate-700 leading-relaxed bg-slate-50 p-4 rounded-lg border border-slate-100">
              {brief.brief_markdown}
            </pre>
            {brief.suggested_issues?.length > 0 && (
              <div>
                <div className="text-xs font-semibold uppercase text-slate-500 mb-2">
                  Recommended IDS Queue
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {brief.suggested_issues.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-lg border border-amber-200 bg-amber-50/50 text-sm"
                    >
                      <div className="font-medium text-slate-900">
                        {idx + 1}. {item.title}
                      </div>
                      <div className="text-xs text-slate-600 mt-0.5">
                        {item.reason}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <p className="text-sm text-slate-500">
            Click <strong>Generate AI L10 Prep Brief</strong> to synthesize this week&apos;s off-track Rocks, Scorecard misses, overdue To-Dos, and incoming Granola/Slack/Email signals.
          </p>
        )}
      </div>

      {/* 90-Minute L10 Runner */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
          <div className="text-xs font-semibold uppercase text-slate-500 mb-2">
            90-Minute EOS Agenda
          </div>
          {AGENDA_STEPS.map((s, idx) => (
            <button
              key={s.id}
              onClick={() => selectStep(idx)}
              className={`w-full text-left px-3 py-2.5 rounded-lg text-sm flex items-center justify-between transition-colors ${
                idx === stepIdx
                  ? "bg-indigo-600 text-white font-medium"
                  : "hover:bg-slate-100 text-slate-700"
              }`}
            >
              <span>{s.label}</span>
              <span
                className={`text-xs ${
                  idx === stepIdx ? "text-indigo-100" : "text-slate-400"
                }`}
              >
                {s.minutes}m
              </span>
            </button>
          ))}
        </div>

        <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                {AGENDA_STEPS[stepIdx].label}
              </h3>
              <p className="text-sm text-slate-500">
                {AGENDA_STEPS[stepIdx].hint}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white font-mono text-lg font-semibold">
                <Clock className="w-4 h-4 text-indigo-400" />
                {mins}:{secs}
              </div>
              <button
                onClick={() => setRunning((r) => !r)}
                className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50"
                title={running ? "Pause" : "Start"}
              >
                {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              </button>
              <button
                onClick={() => {
                  setRunning(false);
                  setSecondsLeft(AGENDA_STEPS[stepIdx].minutes * 60);
                }}
                className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50"
                title="Reset Timer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                Segue Notes (Good News)
              </label>
              <textarea
                value={segueNotes}
                onChange={(e) => setSegueNotes(e.target.value)}
                rows={2}
                placeholder="Personal & professional wins from the team..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                Customer & Employee Headlines
              </label>
              <textarea
                value={headlines}
                onChange={(e) => setHeadlines(e.target.value)}
                rows={3}
                placeholder="Key customer upgrades, churn risks, new hires, or team shoutouts..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-3">
                <label className="text-xs font-semibold uppercase text-slate-500">
                  Meeting Rating (1–10):
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  step={0.5}
                  value={rating}
                  onChange={(e) => setRating(Number(e.target.value))}
                  className="w-20 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-semibold"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={postToSlack}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Send className="w-4 h-4" />
                  Post Recap to Slack
                </button>
                <button
                  onClick={saveMeeting}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {saving ? "Saving..." : "Conclude & Archive L10"}
                </button>
              </div>
            </div>
            {slackStatus && (
              <div className="text-xs text-indigo-700 bg-indigo-50 border border-indigo-100 rounded-lg px-3 py-2">
                {slackStatus}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Archive */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900 mb-3">
          Past L10 Meetings Archive
        </h2>
        {meetings.length === 0 ? (
          <p className="text-sm text-slate-400">No archived L10 meetings yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {meetings.map((m) => (
              <div key={m.id} className="py-3 flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="font-medium text-sm text-slate-900">
                    L10 — {m.meeting_date}
                    {m.facilitator_name && (
                      <span className="text-slate-400 font-normal">
                        {" "}
                        • Facilitated by {m.facilitator_name}
                      </span>
                    )}
                  </div>
                  {m.headlines && (
                    <p className="text-xs text-slate-600 mt-1">{m.headlines}</p>
                  )}
                </div>
                {m.avg_rating !== null && (
                  <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    {m.avg_rating} / 10
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
