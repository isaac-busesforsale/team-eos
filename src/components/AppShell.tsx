"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  Bot,
  CheckSquare,
  ClipboardCheck,
  Compass,
  GitBranch,
  Inbox,
  LayoutDashboard,
  MessageSquareWarning,
  Mountain,
  Plug,
  Sparkles,
  Table2,
  TrendingUp,
  Users,
  Workflow,
} from "lucide-react";

interface MeResponse {
  viewer: {
    name: string;
    email: string;
    simulated: boolean;
  };
  pendingSignalsCount: number;
}

const NAV_GROUPS = [
  {
    label: "Command Center",
    items: [
      { href: "/", label: "EOS Dashboard", icon: LayoutDashboard },
      { href: "/l10", label: "L10 & AI Prep", icon: Sparkles },
      { href: "/inbox", label: "Signal Inbox", icon: Inbox, badge: true },
      { href: "/coach", label: "AI EOS Coach", icon: Bot },
    ],
  },
  {
    label: "Weekly Traction",
    items: [
      { href: "/rocks", label: "Quarterly Rocks", icon: Mountain },
      { href: "/scorecard", label: "Scorecard", icon: Table2 },
      { href: "/issues", label: "IDS Issues", icon: MessageSquareWarning },
      { href: "/todos", label: "To-Dos", icon: CheckSquare },
    ],
  },
  {
    label: "Vision & Health",
    items: [
      { href: "/vto", label: "V/TO", icon: Compass },
      { href: "/accountability", label: "Accountability", icon: GitBranch },
      { href: "/people", label: "People Analyzer", icon: Users },
      { href: "/processes", label: "Core Processes", icon: Workflow },
      { href: "/checkup", label: "Org Checkup", icon: ClipboardCheck },
      { href: "/trends", label: "Health Trends", icon: TrendingUp },
    ],
  },
  {
    label: "Data & Sync",
    items: [{ href: "/integrations", label: "Integrations", icon: Plug }],
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [me, setMe] = useState<MeResponse | null>(null);

  useEffect(() => {
    fetch("/api/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setMe(d);
      })
      .catch(() => undefined);
  }, [pathname]);

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <aside className="w-64 shrink-0 border-r border-slate-200 bg-white flex flex-col justify-between sticky top-0 h-screen overflow-y-auto">
        <div className="p-4">
          <Link href="/" className="flex items-center gap-2.5 px-2 py-2 mb-4">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-sm">
              <Activity className="w-4 h-4" />
            </div>
            <div>
              <div className="font-semibold text-sm tracking-tight text-slate-900">
                Team EOS
              </div>
              <div className="text-[11px] text-slate-500">
                AI Operating System
              </div>
            </div>
          </Link>

          <nav className="space-y-5">
            {NAV_GROUPS.map((group) => (
              <div key={group.label}>
                <div className="px-2.5 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {group.label}
                </div>
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = pathname === item.href;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={`flex items-center justify-between px-2.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                          active
                            ? "bg-indigo-50 text-indigo-700"
                            : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon className="w-4 h-4 shrink-0" />
                          {item.label}
                        </span>
                        {item.badge && me && me.pendingSignalsCount > 0 && (
                          <span className="px-1.5 py-0.5 text-[11px] font-semibold rounded-full bg-indigo-600 text-white">
                            {me.pendingSignalsCount}
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-100 text-xs text-slate-500">
          {me ? (
            <div className="space-y-1">
              <div className="font-medium text-slate-800 truncate">
                {me.viewer.name}
              </div>
              <div className="truncate text-slate-400">{me.viewer.email}</div>
              {me.viewer.simulated && (
                <span className="inline-block mt-1 px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-medium">
                  Local Dev Viewer
                </span>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 text-slate-400">
              <BarChart3 className="w-3.5 h-3.5" />
              Loading workspace...
            </div>
          )}
        </div>
      </aside>

      <main className="flex-1 min-w-0 p-6 lg:p-8 max-w-7xl mx-auto">
        {children}
      </main>
    </div>
  );
}
