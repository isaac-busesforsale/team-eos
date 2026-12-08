"use client";

import { useEffect, useState } from "react";
import { Bot, Send, Trash2 } from "lucide-react";

interface CoachMsg {
  id: number;
  role: "user" | "assistant";
  content: string;
  created_by: string;
}

const STARTER_PROMPTS = [
  "What are our top 3 priorities to IDS in this week's L10?",
  "Audit our current quarterly Rocks — are they SMART and balanced?",
  "Based on our latest Organizational Checkup, where should we focus next?",
  "Summarize our V/TO and check if our Rocks align with our 1-Year Plan.",
];

export default function CoachPage() {
  const [messages, setMessages] = useState<CoachMsg[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);

  const load = async () => {
    const res = await fetch("/api/coach");
    if (res.ok) {
      const d = await res.json();
      setMessages(d.messages ?? []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const ask = async (question: string) => {
    if (!question.trim() || sending) return;
    setSending(true);
    setInput("");
    await fetch("/api/coach", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ question }),
    });
    await load();
    setSending(false);
  };

  const clear = async () => {
    await fetch("/api/coach", { method: "DELETE" });
    setMessages([]);
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">AI EOS Coach</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Chat with an EOS Implementer grounded in your live V/TO, Rocks, Scorecard, Issues, and Checkups.
          </p>
        </div>
        {messages.length > 0 && (
          <button
            onClick={clear}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear Chat
          </button>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white flex flex-col min-h-[480px]">
        <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[560px]">
          {messages.length === 0 ? (
            <div className="space-y-4 py-6">
              <div className="flex items-center gap-2 text-indigo-700 font-medium text-sm">
                <Bot className="w-5 h-5" />
                Ask anything about your team&apos;s live EOS data:
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {STARTER_PROMPTS.map((p) => (
                  <button
                    key={p}
                    onClick={() => ask(p)}
                    className="text-left p-3 rounded-lg border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/40 text-sm text-slate-700 transition-colors"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${
                  m.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3 text-sm whitespace-pre-wrap leading-relaxed ${
                    m.role === "user"
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 text-slate-800"
                  }`}
                >
                  {m.content}
                </div>
              </div>
            ))
          )}
          {sending && (
            <div className="text-xs text-slate-400">
              Analyzing your live EOS workspace...
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(input);
          }}
          className="p-3 border-t border-slate-200 flex gap-2"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask your AI EOS Coach..."
            className="flex-1 rounded-lg border border-slate-200 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
          >
            <Send className="w-4 h-4" /> Send
          </button>
        </form>
      </div>
    </div>
  );
}
