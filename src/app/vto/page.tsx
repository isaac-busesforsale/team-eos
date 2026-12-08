"use client";

import { useEffect, useState } from "react";
import { Save } from "lucide-react";

interface VtoDoc {
  company_name: string;
  core_values: Array<{ name: string; description: string }>;
  core_focus_purpose: string;
  core_focus_niche: string;
  ten_year_target: string;
  marketing_strategy: {
    targetMarket?: string;
    threeUniques?: string[];
    provenProcess?: string;
    guarantee?: string;
  };
  three_year_picture: {
    futureDate?: string;
    revenue?: string;
    profit?: string;
    measurables?: string;
    whatDoesItLookLike?: string[];
  };
  one_year_plan: {
    futureDate?: string;
    revenue?: string;
    profit?: string;
    measurables?: string;
    goals?: string[];
  };
}

export default function VtoPage() {
  const [vto, setVto] = useState<VtoDoc | null>(null);
  const [tab, setTab] = useState<"vision" | "traction">("vision");
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState(false);

  useEffect(() => {
    fetch("/api/vto")
      .then((r) => r.json())
      .then((d) => setVto(d.vto));
  }, []);

  const save = async () => {
    if (!vto) return;
    setSaving(true);
    await fetch("/api/vto", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(vto),
    });
    setSaving(false);
    setSavedMsg(true);
    setTimeout(() => setSavedMsg(false), 3000);
  };

  if (!vto) return <div className="text-sm text-slate-500">Loading V/TO...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            V/TO — Vision / Traction Organizer
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Your company&apos;s two-page strategic compass: where you&apos;re going and how you&apos;ll get there.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
            {(["vision", "traction"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold capitalize ${
                  tab === t
                    ? "bg-indigo-600 text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
          <button
            onClick={save}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? "Saving..." : savedMsg ? "Saved!" : "Save V/TO"}
          </button>
        </div>
      </div>

      {tab === "vision" ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <h2 className="font-semibold text-slate-900">
              Company & Core Focus
            </h2>
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                Company Name
              </label>
              <input
                value={vto.company_name}
                onChange={(e) =>
                  setVto({ ...vto, company_name: e.target.value })
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                Purpose / Cause / Passion
              </label>
              <textarea
                value={vto.core_focus_purpose}
                onChange={(e) =>
                  setVto({ ...vto, core_focus_purpose: e.target.value })
                }
                rows={2}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                Our Niche
              </label>
              <input
                value={vto.core_focus_niche}
                onChange={(e) =>
                  setVto({ ...vto, core_focus_niche: e.target.value })
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                10-Year Target
              </label>
              <textarea
                value={vto.ten_year_target}
                onChange={(e) =>
                  setVto({ ...vto, ten_year_target: e.target.value })
                }
                rows={2}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-slate-900">Core Values</h2>
              <button
                onClick={() =>
                  setVto({
                    ...vto,
                    core_values: [
                      ...(vto.core_values ?? []),
                      { name: "", description: "" },
                    ],
                  })
                }
                className="text-xs font-semibold text-indigo-600 hover:underline"
              >
                + Add Value
              </button>
            </div>
            <div className="space-y-3">
              {(vto.core_values ?? []).map((cv, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                  <input
                    value={cv.name}
                    onChange={(e) => {
                      const next = [...vto.core_values];
                      next[idx] = { ...cv, name: e.target.value };
                      setVto({ ...vto, core_values: next });
                    }}
                    placeholder="Value name"
                    className="sm:col-span-2 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium"
                  />
                  <input
                    value={cv.description}
                    onChange={(e) => {
                      const next = [...vto.core_values];
                      next[idx] = { ...cv, description: e.target.value };
                      setVto({ ...vto, core_values: next });
                    }}
                    placeholder="What it means..."
                    className="sm:col-span-3 rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="font-semibold text-slate-900">Marketing Strategy</h2>
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                Target Market
              </label>
              <textarea
                value={vto.marketing_strategy?.targetMarket ?? ""}
                onChange={(e) =>
                  setVto({
                    ...vto,
                    marketing_strategy: {
                      ...vto.marketing_strategy,
                      targetMarket: e.target.value,
                    },
                  })
                }
                rows={2}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                Three Uniques (one per line)
              </label>
              <textarea
                value={(vto.marketing_strategy?.threeUniques ?? []).join("\n")}
                onChange={(e) =>
                  setVto({
                    ...vto,
                    marketing_strategy: {
                      ...vto.marketing_strategy,
                      threeUniques: e.target.value.split("\n"),
                    },
                  })
                }
                rows={3}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                Proven Process
              </label>
              <input
                value={vto.marketing_strategy?.provenProcess ?? ""}
                onChange={(e) =>
                  setVto({
                    ...vto,
                    marketing_strategy: {
                      ...vto.marketing_strategy,
                      provenProcess: e.target.value,
                    },
                  })
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="font-semibold text-slate-900">3-Year Picture</h2>
            <div className="grid grid-cols-2 gap-3">
              <input
                value={vto.three_year_picture?.revenue ?? ""}
                onChange={(e) =>
                  setVto({
                    ...vto,
                    three_year_picture: {
                      ...vto.three_year_picture,
                      revenue: e.target.value,
                    },
                  })
                }
                placeholder="Revenue target"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                value={vto.three_year_picture?.profit ?? ""}
                onChange={(e) =>
                  setVto({
                    ...vto,
                    three_year_picture: {
                      ...vto.three_year_picture,
                      profit: e.target.value,
                    },
                  })
                }
                placeholder="Profit target"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <input
              value={vto.three_year_picture?.measurables ?? ""}
              onChange={(e) =>
                setVto({
                  ...vto,
                  three_year_picture: {
                    ...vto.three_year_picture,
                    measurables: e.target.value,
                  },
                })
              }
              placeholder="Key measurables"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <textarea
              value={(vto.three_year_picture?.whatDoesItLookLike ?? []).join(
                "\n",
              )}
              onChange={(e) =>
                setVto({
                  ...vto,
                  three_year_picture: {
                    ...vto.three_year_picture,
                    whatDoesItLookLike: e.target.value.split("\n"),
                  },
                })
              }
              rows={4}
              placeholder="What does it look like? (one bullet per line)"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 max-w-3xl">
          <h2 className="font-semibold text-slate-900">1-Year Plan</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              value={vto.one_year_plan?.futureDate ?? ""}
              onChange={(e) =>
                setVto({
                  ...vto,
                  one_year_plan: {
                    ...vto.one_year_plan,
                    futureDate: e.target.value,
                  },
                })
              }
              placeholder="Future Date (YYYY-MM-DD)"
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              value={vto.one_year_plan?.revenue ?? ""}
              onChange={(e) =>
                setVto({
                  ...vto,
                  one_year_plan: {
                    ...vto.one_year_plan,
                    revenue: e.target.value,
                  },
                })
              }
              placeholder="1-Year Revenue"
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              value={vto.one_year_plan?.profit ?? ""}
              onChange={(e) =>
                setVto({
                  ...vto,
                  one_year_plan: {
                    ...vto.one_year_plan,
                    profit: e.target.value,
                  },
                })
              }
              placeholder="1-Year Profit"
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <input
            value={vto.one_year_plan?.measurables ?? ""}
            onChange={(e) =>
              setVto({
                ...vto,
                one_year_plan: {
                  ...vto.one_year_plan,
                  measurables: e.target.value,
                },
              })
            }
            placeholder="1-Year Measurables"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <div>
            <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
              3–7 Annual Goals (one per line)
            </label>
            <textarea
              value={(vto.one_year_plan?.goals ?? []).join("\n")}
              onChange={(e) =>
                setVto({
                  ...vto,
                  one_year_plan: {
                    ...vto.one_year_plan,
                    goals: e.target.value.split("\n"),
                  },
                })
              }
              rows={6}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </div>
      )}
    </div>
  );
}
