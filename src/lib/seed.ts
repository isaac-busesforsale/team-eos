import { sql } from "./db";

export const DEFAULT_GOOGLE_SHEET_ID =
  "18HKcLq1c4OjOxobDNgBv2kLvfh_yF3XcCEKsPiSs_Jc";

export const CHECKUP_QUESTIONS: Array<{
  id: number;
  component: "Vision" | "People" | "Data" | "Issues" | "Process" | "Traction";
  text: string;
}> = [
  { id: 1, component: "Vision", text: "We have a clear vision in writing that has been properly communicated and is shared by everyone in the company." },
  { id: 2, component: "Vision", text: "Our core values are clear, and we are hiring, reviewing, rewarding, and firing around them." },
  { id: 3, component: "Vision", text: "Our Core Focus (sweet spot) is clear, and we keep our people, systems, and processes aligned and focused on it." },
  { id: 4, component: "Vision", text: "Our 10-Year Target is clear, and it has been communicated to everyone." },
  { id: 5, component: "Vision", text: "Our target market (The List) is clear, and our sales and marketing efforts are focused on it." },
  { id: 6, component: "Vision", text: "Our 3 Uniques are clear, and all of our marketing and sales efforts communicate them." },
  { id: 7, component: "Vision", text: "We have a proven process for doing business with our customers. It has been named and visually illustrated, and everyone uses it." },
  { id: 8, component: "People", text: "All of the people in our organization are the Right People (they share our core values)." },
  { id: 9, component: "People", text: "Our Accountability Chart (the right structure for our organization) is clear, complete, and constantly updated." },
  { id: 10, component: "People", text: "Everyone is in the Right Seat (they GWC: Get it, Want it, and have the Capacity to do their job well)." },
  { id: 11, component: "People", text: "Our leadership team is open, honest, and demonstrates high trust." },
  { id: 12, component: "Data", text: "Everyone has a number (Scorecard measurable) and is accountable for hitting it every week." },
  { id: 13, component: "Data", text: "We have a budget and are monitoring it regularly (profit & loss, cash flow)." },
  { id: 14, component: "Issues", text: "We have a culture of openness where everyone feels comfortable identifying issues without fear of retribution." },
  { id: 15, component: "Issues", text: "We have an Issues List and are skilled at solving issues permanently using IDS (Identify, Discuss, Solve)." },
  { id: 16, component: "Process", text: "Our core processes are documented, simplified, and followed by all (FBA)." },
  { id: 17, component: "Process", text: "We have systems for receiving regular feedback from customers and employees, so we always know their level of satisfaction." },
  { id: 18, component: "Traction", text: "Everyone in the organization has Rocks (90-day priorities) and is focused on them." },
  { id: 19, component: "Traction", text: "Everyone is engaged in regular weekly Level 10 meetings that start on time, end on time, and follow the agenda." },
  { id: 20, component: "Traction", text: "All meetings are on the same day and at the same time each week, have the same printed agenda, start on time, and end on time." },
];

export function getRecentWeekStarts(count = 13): string[] {
  const weeks: string[] = [];
  const now = new Date();
  const day = now.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(now.getDate() + diffToMonday);
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(monday);
    d.setDate(monday.getDate() - i * 7);
    weeks.push(d.toISOString().slice(0, 10));
  }
  return weeks;
}

export function getCurrentQuarter(): string {
  const now = new Date();
  const q = Math.floor(now.getMonth() / 3) + 1;
  return `${now.getFullYear()}-Q${q}`;
}

export async function ensureIntegrationDefaults(): Promise<void> {
  const defaults: Array<{ provider: string; settings: Record<string, unknown> }> = [
    {
      provider: "google_sheets",
      settings: {
        spreadsheetId: DEFAULT_GOOGLE_SHEET_ID,
        sheetUrl: `https://docs.google.com/spreadsheets/d/${DEFAULT_GOOGLE_SHEET_ID}/edit`,
        tabs: {
          scorecard: "Scorecard",
          rocks: "Rocks",
          issues: "Issues",
          todos: "To-Dos",
          vto: "VTO",
        },
      },
    },
    {
      provider: "slack",
      settings: {
        ingestChannels: ["#leadership", "#product", "#customer-feedback"],
        l10RecapChannel: "#leadership",
      },
    },
    {
      provider: "granola",
      settings: {
        autoExtract: true,
        meetingTags: ["L10", "Leadership", "Customer Call", "1:1"],
      },
    },
    {
      provider: "email",
      settings: {
        query: "label:leadership OR label:escalations newer_than:7d",
      },
    },
    {
      provider: "notion",
      settings: {
        processesDatabaseId: "",
      },
    },
    {
      provider: "jira",
      settings: {
        projectKey: "",
      },
    },
  ];

  for (const item of defaults) {
    await sql(
      `insert into integration_configs (provider, settings)
       values ($1, $2::jsonb)
       on conflict (provider) do nothing`,
      [item.provider, JSON.stringify(item.settings)],
    );
  }
}

export async function resetAllData(): Promise<void> {
  await sql("delete from coach_messages");
  await sql("delete from l10_prep_briefs");
  await sql("delete from ingested_signals");
  await sql("delete from org_checkups");
  await sql("delete from core_processes");
  await sql("delete from people_reviews");
  await sql("delete from todos");
  await sql("delete from l10_meetings");
  await sql("delete from issues");
  await sql("delete from scorecard_entries");
  await sql("delete from scorecard_metrics");
  await sql("delete from rocks");
  await sql("delete from accountability_seats");
  await sql("delete from vto");
  await sql("delete from team_members where sub is null");
  await ensureIntegrationDefaults();
}

export async function seedSampleData(): Promise<{ seeded: boolean }> {
  await resetAllData();
  const quarter = getCurrentQuarter();
  const weeks = getRecentWeekStarts(13);

  const memberSeeds = [
    { name: "Alex Rivera", email: "alex@example.com", role_title: "Visionary / CEO" },
    { name: "Jordan Kim", email: "jordan@example.com", role_title: "Integrator / COO" },
    { name: "Sam Patel", email: "sam@example.com", role_title: "VP Engineering" },
    { name: "Maya Chen", email: "maya@example.com", role_title: "Head of Growth" },
    { name: "Taylor Brooks", email: "taylor@example.com", role_title: "Head of Finance & Ops" },
  ];

  const memberIds: number[] = [];
  for (const m of memberSeeds) {
    const rows = await sql<{ id: number }>(
      `insert into team_members (name, email, role_title) values ($1, $2, $3) returning id`,
      [m.name, m.email, m.role_title],
    );
    memberIds.push(rows[0].id);
  }
  const [alex, jordan, sam, maya, taylor] = memberIds;

  // V/TO
  await sql(
    `insert into vto (
      id, company_name, core_values, core_focus_purpose, core_focus_niche,
      ten_year_target, marketing_strategy, three_year_picture, one_year_plan, updated_by
    ) values (1, $1, $2::jsonb, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb, 'Sample Seed')
    on conflict (id) do update set
      company_name = excluded.company_name,
      core_values = excluded.core_values,
      core_focus_purpose = excluded.core_focus_purpose,
      core_focus_niche = excluded.core_focus_niche,
      ten_year_target = excluded.ten_year_target,
      marketing_strategy = excluded.marketing_strategy,
      three_year_picture = excluded.three_year_picture,
      one_year_plan = excluded.one_year_plan,
      updated_at = now()`,
    [
      "Acme Co (Sample EOS Data)",
      JSON.stringify([
        { name: "Extreme Ownership", description: "We own outcomes end-to-end without blame." },
        { name: "Bias for Clarity", description: "Simple, written decisions beat vague consensus." },
        { name: "Customer Obsession", description: "Every Rock ties back to real customer impact." },
        { name: "High-Trust Candor", description: "Surface issues fast, debate honestly, commit fully." },
      ]),
      "Help ambitious teams operate with calm, compounding clarity.",
      "AI-native operational software for high-growth B2B teams.",
      "$100M ARR powering 10,000 leadership teams globally by 2036.",
      JSON.stringify({
        targetMarket: "Series A–C B2B SaaS & services teams (25–300 employees) running on EOS.",
        threeUniques: [
          "Live sync with Slack, Granola, and Google Sheets — zero manual status chasing",
          "AI L10 Prep that surfaces real anomalies before the meeting starts",
          "Built for leadership teams who want speed over bloated enterprise software",
        ],
        provenProcess: "1. Focus Day Import -> 2. Weekly L10 Cadence -> 3. 90-Day Rock Execution -> 4. Quarterly Health Review",
        guarantee: "90% on-time L10 prep and measurable Rock clarity within 30 days.",
      }),
      JSON.stringify({
        futureDate: "2029-12-31",
        revenue: "$24M ARR",
        profit: "20% EBITDA",
        measurables: "1,200 active teams, <4% annual logo churn, NPS > 65",
        whatDoesItLookLike: [
          "Category leader for AI-assisted team operating systems",
          "Self-serve onboarding converts 35% of trials to paid teams",
          "Leadership team runs fully autonomous quarterly planning",
        ],
      }),
      JSON.stringify({
        futureDate: "2027-12-31",
        revenue: "$6M ARR",
        profit: "Break-even / Cash-flow positive",
        measurables: "300 active teams, 95% weekly L10 retention",
        goals: [
          "Launch live Google Sheets, Slack, and Granola sync",
          "Hit $500K MRR with <12 month CAC payback",
          "Document all 6 core processes at >=85% FBA",
          "Maintain Organizational Checkup score >= 80",
        ],
      }),
    ],
  );

  // Accountability Chart
  const sVisionary = (
    await sql<{ id: number }>(
      `insert into accountability_seats (parent_seat_id, title, owner_id, roles, sort_order)
       values (null, 'Visionary', $1, $2::jsonb, 1) returning id`,
      [
        alex,
        JSON.stringify([
          "Big ideas & product vision",
          "Key customer & investor relationships",
          "Culture & Core Values guardian",
          "Strategic partnerships",
          "R&D and long-term bets",
        ]),
      ],
    )
  )[0].id;

  const sIntegrator = (
    await sql<{ id: number }>(
      `insert into accountability_seats (parent_seat_id, title, owner_id, roles, sort_order)
       values ($1, 'Integrator', $2, $3::jsonb, 1) returning id`,
      [
        sVisionary,
        jordan,
        JSON.stringify([
          "LMA (Lead, Manage, Hold Accountable) leadership team",
          "P&L, business plan & 1-Year Plan execution",
          "Remove cross-functional obstacles & resolve issues",
          "Run weekly Level 10 meetings",
          "Special projects & operational cadence",
        ]),
      ],
    )
  )[0].id;

  await sql(
    `insert into accountability_seats (parent_seat_id, title, owner_id, roles, sort_order) values
     ($1, 'Product & Engineering', $2, $3::jsonb, 1),
     ($1, 'Sales & Marketing', $4, $5::jsonb, 2),
     ($1, 'Finance & Operations', $6, $7::jsonb, 3)`,
    [
      sIntegrator,
      sam,
      JSON.stringify([
        "LMA engineering & product design",
        "Ship quarterly roadmap Rocks on schedule",
        "99.95% uptime & security posture",
        "AI quality & integration reliability",
        "Technical architecture & velocity",
      ]),
      maya,
      JSON.stringify([
        "LMA sales, marketing & customer success",
        "Hit weekly qualified pipeline & new ARR targets",
        "Own customer onboarding & net dollar retention",
        "Brand positioning & demand generation",
        "Voice of the customer into product",
      ]),
      taylor,
      JSON.stringify([
        "LMA finance, legal & people ops",
        "Monthly financial close & 13-week cash forecast",
        "HR, recruiting pipeline & quarterly reviews",
        "Vendor & SaaS spend optimization",
        "Compliance & audit readiness",
      ]),
    ],
  );

  // Rocks (Current Quarter + Previous Quarter for Trends)
  const rockSeeds = [
    {
      quarter,
      title: "Migrate EOS Tracker from Google Sheets & launch live sync",
      owner_id: jordan,
      is_company_rock: true,
      status: "on_track",
      measurable_outcome: "100% of leadership Scorecard, Rocks, and L10s running live in Team EOS app.",
      milestones: [
        { text: "Map existing Google Sheet tabs to Postgres schema", done: true },
        { text: "Connect Slack & Granola signal ingestion", done: true },
        { text: "Run first 3 consecutive L10 meetings with AI Prep", done: false },
      ],
      due_date: "2026-12-31",
    },
    {
      quarter,
      title: "Grow qualified enterprise pipeline to $1.5M",
      owner_id: maya,
      is_company_rock: true,
      status: "off_track",
      measurable_outcome: "$1.5M in stage-2+ pipeline with >= 25% win rate.",
      milestones: [
        { text: "Launch outbound sequence for EOS-certified agencies", done: true },
        { text: "Publish 3 customer case studies", done: false },
        { text: "Close 8 pilot conversions", done: false },
      ],
      due_date: "2026-12-31",
    },
    {
      quarter,
      title: "Ship AI L10 Prep v1 with <10s brief generation",
      owner_id: sam,
      is_company_rock: true,
      status: "on_track",
      measurable_outcome: "Weekly L10 brief synthesized automatically from Rocks, Scorecard, Slack, and Granola.",
      milestones: [
        { text: "Build unified signal ingestion table", done: true },
        { text: "Launch human-in-the-loop approval inbox", done: true },
        { text: "Add Slack recap export", done: false },
      ],
      due_date: "2026-12-31",
    },
    {
      quarter,
      title: "Close monthly books by business day 5 & build 13-week cash model",
      owner_id: taylor,
      is_company_rock: false,
      status: "done",
      measurable_outcome: "Automated P&L + cash forecast reviewed in every L10.",
      milestones: [
        { text: "Reconcile SaaS billing & payroll feeds", done: true },
        { text: "Publish 13-week rolling cash dashboard", done: true },
      ],
      due_date: "2026-12-15",
    },
    {
      quarter: "2026-Q3",
      title: "Close $4M Seed Extension",
      owner_id: alex,
      is_company_rock: true,
      status: "done",
      measurable_outcome: "Funds wired with 24+ months runway.",
      milestones: [{ text: "Term sheet signed & closed", done: true }],
      due_date: "2026-09-30",
    },
    {
      quarter: "2026-Q3",
      title: "Hire VP Engineering & Head of Growth",
      owner_id: jordan,
      is_company_rock: true,
      status: "done",
      measurable_outcome: "Both seats filled with Right Person / Right Seat.",
      milestones: [{ text: "Offers accepted & onboarded", done: true }],
      due_date: "2026-09-30",
    },
    {
      quarter: "2026-Q3",
      title: "Reduce onboarding time-to-value under 48 hours",
      owner_id: sam,
      is_company_rock: true,
      status: "off_track",
      measurable_outcome: "Median team live within 48h of signup.",
      milestones: [{ text: "Self-serve importer shipped", done: false }],
      due_date: "2026-09-30",
    },
  ];

  for (const r of rockSeeds) {
    await sql(
      `insert into rocks (quarter, title, owner_id, is_company_rock, status, measurable_outcome, milestones, due_date)
       values ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)`,
      [
        r.quarter,
        r.title,
        r.owner_id,
        r.is_company_rock,
        r.status,
        r.measurable_outcome,
        JSON.stringify(r.milestones),
        r.due_date,
      ],
    );
  }

  // Scorecard Metrics + 13 weeks of entries
  const metricSeeds = [
    { name: "New Qualified Demos", owner_id: maya, op: ">=", goal: 18, unit: "demos", series: [14, 16, 19, 17, 20, 21, 18, 19, 15, 16, 14, 15, 13] },
    { name: "Weekly New ARR", owner_id: maya, op: ">=", goal: 25, unit: "$k", series: [18, 22, 26, 28, 24, 30, 27, 29, 25, 31, 22, 26, 28] },
    { name: "Active Weekly L10 Teams", owner_id: sam, op: ">=", goal: 85, unit: "teams", series: [68, 71, 74, 76, 79, 82, 84, 86, 88, 91, 93, 95, 98] },
    { name: "P1/P2 Support Tickets", owner_id: sam, op: "<=", goal: 5, unit: "tickets", series: [7, 6, 4, 5, 3, 4, 6, 4, 3, 5, 4, 3, 2] },
    { name: "Cash Runway", owner_id: taylor, op: ">=", goal: 18, unit: "mo", series: [21, 21, 20.5, 20.5, 20, 20, 19.8, 19.5, 19.5, 19.2, 19, 19, 18.8] },
    { name: "To-Do Completion Rate", owner_id: jordan, op: ">=", goal: 90, unit: "%", series: [82, 85, 88, 91, 90, 94, 89, 92, 95, 91, 88, 93, 92] },
  ];

  for (let idx = 0; idx < metricSeeds.length; idx++) {
    const m = metricSeeds[idx];
    const mRow = (
      await sql<{ id: number }>(
        `insert into scorecard_metrics (name, owner_id, goal_operator, goal_value, unit, sort_order)
         values ($1, $2, $3, $4, $5, $6) returning id`,
        [m.name, m.owner_id, m.op, m.goal, m.unit, idx + 1],
      )
    )[0];
    for (let w = 0; w < weeks.length; w++) {
      await sql(
        `insert into scorecard_entries (metric_id, week_start, value)
         values ($1, $2, $3)`,
        [mRow.id, weeks[w], m.series[w] ?? m.goal],
      );
    }
  }

  // Issues (Short-Term & Long-Term)
  const issue1 = (
    await sql<{ id: number }>(
      `insert into issues (title, description, scope, priority_rank, owner_id, status, source)
       values ($1, $2, 'short_term', 1, $3, 'open', 'scorecard') returning id`,
      [
        "Qualified demos below goal for 4 consecutive weeks",
        "Demos dropped from 19 to 13/week; outbound reply rate dipped after messaging change.",
        maya,
      ],
    )
  )[0].id;

  await sql(
    `insert into issues (title, description, scope, priority_rank, owner_id, status, source) values
     ($1, $2, 'short_term', 2, $3, 'open', 'granola'),
     ($4, $5, 'short_term', 3, $6, 'open', 'slack'),
     ($7, $8, 'long_term', 1, $9, 'open', 'manual'),
     ($10, $11, 'long_term', 2, $12, 'open', 'manual')`,
    [
      "Enterprise SSO blocker raised on Acme customer call",
      "From Granola call notes: prospect requires SAML SSO before signing $48k annual contract.",
      sam,
      "Sales-to-Onboarding handoff missing Rock context",
      "Flagged in #customer-feedback: CS team asks customers to repeat V/TO details already shared in sales.",
      jordan,
      "Evaluate SOC 2 Type II timeline for H2 2027",
      "Enterprise deals >$50k increasingly ask for SOC 2 Type II report.",
      taylor,
      "International pricing & multi-currency billing",
      "3 inbound UK/EU teams asked for GBP/EUR invoicing.",
      alex,
    ],
  );

  // L10 Meetings history
  const lastMeetingId = (
    await sql<{ id: number }>(
      `insert into l10_meetings (meeting_date, facilitator_id, segue_notes, headlines, rating_scores, avg_rating, status, summary_json)
       values ($1, $2, $3, $4, $5::jsonb, 9.0, 'completed', $6::jsonb) returning id`,
      [
        weeks[weeks.length - 2],
        jordan,
        "Alex: closed key advisory partner. Sam: shipped ingestion pipeline ahead of schedule.",
        "Customer: Northstar upgraded to annual. Employee: Welcome two new engineers!",
        JSON.stringify([
          { member: "Alex Rivera", score: 9 },
          { member: "Jordan Kim", score: 9 },
          { member: "Sam Patel", score: 9.5 },
          { member: "Maya Chen", score: 8.5 },
          { member: "Taylor Brooks", score: 9 },
        ]),
        JSON.stringify({ issuesSolved: 3, todosCreated: 5 }),
      ],
    )
  )[0].id;

  // To-Dos
  const nextWeek = new Date();
  nextWeek.setDate(nextWeek.getDate() + 5);
  const dueStr = nextWeek.toISOString().slice(0, 10);
  await sql(
    `insert into todos (title, owner_id, due_date, completed, source_issue_id, l10_meeting_id) values
     ('Audit last 20 outbound sequences and propose A/B test', $1, $5, false, $6, $7),
     ('Share SAML SSO engineering effort estimate before Thursday L10', $2, $5, false, null, $7),
     ('Publish 1-page Sales-to-CS handoff checklist in Notion', $3, $5, true, null, $7),
     ('Confirm Google Service Account access to EOS tracker sheet', $4, $5, false, null, $7)`,
    [maya, sam, jordan, taylor, dueStr, issue1, lastMeetingId],
  );

  // People Analyzer
  for (const mId of memberIds) {
    await sql(
      `insert into people_reviews (member_id, quarter, core_value_ratings, gets_it, wants_it, capacity, notes)
       values ($1, $2, $3::jsonb, true, true, true, 'Strong alignment with team Core Values and seat accountabilities.')`,
      [
        mId,
        quarter,
        JSON.stringify({
          "Extreme Ownership": "+",
          "Bias for Clarity": "+",
          "Customer Obsession": "+",
          "High-Trust Candor": mId === maya ? "+/-" : "+",
        }),
      ],
    );
  }

  // Core Processes
  await sql(
    `insert into core_processes (name, owner_id, description, steps, fba_score, last_audited_at) values
     ('Weekly L10 Operating Cadence', $1, 'How leadership prepares, runs, and follows up on weekly Level 10 meetings.', $4::jsonb, 92, now()),
     ('Enterprise Sales & Discovery', $2, 'From inbound/outbound qualification through pilot and annual contract close.', $5::jsonb, 78, now()),
     ('Release & Incident Response', $3, 'Weekly deploy rhythm, automated checks, and P1 escalation.', $6::jsonb, 88, now())`,
    [
      jordan,
      maya,
      sam,
      JSON.stringify([
        "Update Scorecard & Rock status by Monday 5pm",
        "Review AI L10 Prep brief Tuesday morning",
        "Run 90-minute L10 strictly on time",
        "Post L10 recap & 7-day To-Dos to #leadership",
      ]),
      JSON.stringify([
        "Qualify ICP fit (25–300 employees, active EOS)",
        "Run 30-minute discovery with Integrator/Visionary",
        "Import sample Scorecard & Rocks into pilot",
        "Handoff summary to CS within 24 hours of close",
      ]),
      JSON.stringify([
        "PR review + automated typecheck & migration check",
        "Canary verify before production rollout",
        "Log any P1 incident as Short-Term IDS Issue",
      ]),
    ],
  );

  // Organizational Checkups (2 historical snapshots for Trends)
  const prevAnswers = [4, 4, 4, 4, 3, 4, 3, 4, 4, 4, 4, 4, 4, 4, 3, 3, 3, 4, 4, 4];
  const currAnswers = [5, 4, 4, 5, 4, 4, 4, 4, 5, 4, 5, 4, 4, 5, 4, 4, 3, 4, 5, 4];
  const scoreComponents = (ans: number[]) => {
    const groups: Record<string, number[]> = {};
    CHECKUP_QUESTIONS.forEach((q, i) => {
      groups[q.component] ??= [];
      groups[q.component].push(ans[i] ?? 3);
    });
    const out: Record<string, number> = {};
    for (const [k, vals] of Object.entries(groups)) {
      out[k] = Math.round((vals.reduce((a, b) => a + b, 0) / (vals.length * 5)) * 100);
    }
    return out;
  };
  await sql(
    `insert into org_checkups (taken_at, taken_by, answers, total_score, component_scores) values
     ('2026-09-15', 'Jordan Kim', $1::jsonb, $2, $3::jsonb),
     ('2026-12-01', 'Jordan Kim', $4::jsonb, $5, $6::jsonb)`,
    [
      JSON.stringify(prevAnswers),
      prevAnswers.reduce((a, b) => a + b, 0),
      JSON.stringify(scoreComponents(prevAnswers)),
      JSON.stringify(currAnswers),
      currAnswers.reduce((a, b) => a + b, 0),
      JSON.stringify(scoreComponents(currAnswers)),
    ],
  );

  // Sample Ingested Signals (Granola, Slack, Email)
  await sql(
    `insert into ingested_signals (source, title, raw_content, author, extracted_items, status) values
     ('granola', 'Granola Call: Weekly GTM Sync', 'Discussed Q4 pipeline dip. Maya noted outbound sequence v3 dropped reply rates from 6% to 2.8%. Action: Maya to revert to v2 copy by Friday. Also Enterprise prospect Vertex Labs asked for SAML SSO + audit logs before signing.', 'Maya Chen', $1::jsonb, 'pending'),
     ('slack', '#customer-feedback: Onboarding friction thread', 'CS flagged 3 teams struggling to map multi-tab Google Sheets scorecards during self-serve setup. Suggestion: add a 1-click tab mapper template.', 'Jordan Kim', $2::jsonb, 'pending'),
     ('email', 'Email: Investor Q4 Update Feedback', 'Board advisor praised weekly L10 retention (95%) and asked whether we can maintain <12mo CAC payback while scaling outbound.', 'Alex Rivera', $3::jsonb, 'pending')`,
    [
      JSON.stringify([
        { type: "issue", title: "Outbound v3 reply rate dropped from 6% to 2.8%", owner: "Maya Chen", scope: "short_term" },
        { type: "todo", title: "Revert outbound sequence to v2 copy and benchmark for 7 days", owner: "Maya Chen" },
        { type: "headline", title: "Vertex Labs enterprise prospect ($48k) evaluating SAML SSO" },
      ]),
      JSON.stringify([
        { type: "issue", title: "Multi-tab Google Sheets onboarding friction for new teams", owner: "Sam Patel", scope: "short_term" },
        { type: "todo", title: "Ship 1-click Google Sheets tab mapper template", owner: "Sam Patel" },
      ]),
      JSON.stringify([
        { type: "headline", title: "Board advisor highlighted 95% weekly L10 retention milestone" },
        { type: "issue", title: "Validate CAC payback stays <12 months as outbound scales", owner: "Taylor Brooks", scope: "long_term" },
      ]),
    ],
  );

  await ensureIntegrationDefaults();
  return { seeded: true };
}
