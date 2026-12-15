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
      provider: "hubspot",
      settings: {
        scopes: ["crm.objects.deals.read", "crm.objects.contacts.read"],
      },
    },
    {
      provider: "command_center",
      settings: {
        endpointPath: "/api/eos/metrics",
      },
    },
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

async function workspaceIsEmpty(): Promise<boolean> {
  const rows = await sql<{ n: string }>(
    `select (
       (select count(*) from rocks) +
       (select count(*) from scorecard_metrics) +
       (select count(*) from vto)
     )::text as n`,
  );
  return Number(rows[0]?.n ?? 0) === 0;
}

async function sampleDataAlreadyLoaded(): Promise<boolean> {
  const rows = await sql<{ settings: { loaded?: boolean } }>(
    `select settings from integration_configs where provider = 'sample_data'`,
  );
  return rows[0]?.settings?.loaded === true;
}

async function markSampleDataLoaded(): Promise<void> {
  await sql(
    `insert into integration_configs (provider, settings)
     values ('sample_data', '{"loaded":true}'::jsonb)
     on conflict (provider) do update
       set settings = excluded.settings, updated_at = now()`,
  );
}

let sampleLoad: Promise<void> | null = null;

/** Load the BusesForSale tracker the first time the workspace is opened. A later reset stays empty. */
export async function ensureSampleData(): Promise<void> {
  if (await sampleDataAlreadyLoaded()) return;
  if (!sampleLoad) {
    sampleLoad = (async () => {
      if (await sampleDataAlreadyLoaded()) return;
      if (await workspaceIsEmpty()) await seedSampleData();
      await markSampleDataLoaded();
    })().finally(() => {
      sampleLoad = null;
    });
  }
  await sampleLoad;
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
  await sql(
    `insert into integration_configs (provider, settings)
     values ('sample_data', '{"loaded":true}'::jsonb)
     on conflict (provider) do update
       set settings = excluded.settings, updated_at = now()`,
  );
}

export async function seedSampleData(): Promise<{ seeded: boolean }> {
  await resetAllData();
  const quarter = getCurrentQuarter();
  const weeks = getRecentWeekStarts(13);

  const memberSeeds = [
    { name: "Isaac", email: "isaac@busesforsale.com", role_title: "Visionary / Interim Integrator" },
    { name: "George", email: "george@busesforsale.com", role_title: "Sales" },
    { name: "Corey", email: "corey@busesforsale.com", role_title: "Marketing" },
    { name: "Darius", email: "darius@busesforsale.com", role_title: "Operations" },
    { name: "Neal", email: "neal@busesforsale.com", role_title: "Technology" },
    { name: "Sal", email: "sal@busesforsale.com", role_title: "Sales Manager" },
    { name: "Amanda", email: "amanda@busesforsale.com", role_title: "Team Member" },
  ];

  const memberIds: number[] = [];
  for (const m of memberSeeds) {
    const rows = await sql<{ id: number }>(
      `insert into team_members (name, email, role_title) values ($1, $2, $3) returning id`,
      [m.name, m.email, m.role_title],
    );
    memberIds.push(rows[0].id);
  }
  const [isaac, george, corey, darius, neal, sal, amanda] = memberIds;

  // V/TO
  await sql(
    `insert into vto (
      id, company_name, core_values, core_focus_purpose, core_focus_niche,
      ten_year_target, marketing_strategy, three_year_picture, one_year_plan, updated_by
    ) values (1, $1, $2::jsonb, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb, 'Google Sheet Seed')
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
      "BusesForSale.com",
      JSON.stringify([
        { name: "Drive", description: "Push through obstacles and own outcomes end-to-end." },
        { name: "Reliability", description: "Follow through on commitments to teammates and bus buyers." },
        { name: "Execution", description: "Turn plans into measurable weekly traction." },
        { name: "Accountability", description: "Own your seat, your number, and your 7-day to-dos." },
        { name: "Mastery", description: "Continuously sharpen our craft in buying, merchandising, and selling buses." },
      ]),
      "Make buying and selling commercial buses simple, transparent, and trustworthy.",
      "Commercial and specialty used bus marketplace and dealership.",
      "The #1 trusted marketplace for buying, financing, and selling commercial buses in North America.",
      JSON.stringify({
        targetMarket: "Fleet operators, churches, schools, shuttle services, and commercial bus buyers nationwide.",
        threeUniques: [
          "Nationwide curated inventory with transparent inspection and merchandising standards",
          "Irresistible offers including warrantied bus options for buyer peace of mind",
          "In-house financing and dedicated multi-bus fleet advisory",
        ],
        provenProcess: "1. Discovery & Need Match -> 2. First Inventory Proposal -> 3. Inspection & Warranty/Financing -> 4. Delivery & Post-Sale Follow-Up",
        guarantee: "Transparent condition reporting and warrantied options on qualifying inventory (to be finalized Jan 6).",
      }),
      JSON.stringify({
        futureDate: "2029-12-31",
        revenue: "To be finalized at Vision Building Part 2 (Jan 6-7)",
        profit: "Expanding gross margin via buy-box discipline and in-house financing",
        measurables: "Fast-turning sales-ready inventory, repeat fleet buyers, and high-trust NPS",
        whatDoesItLookLike: [
          "Dedicated Vehicle Acquisition and Financing & Capital leadership seats",
          "Fast, high-converting website with Sell Your Bus marketplace",
          "Single source of truth across HubSpot, Micro21, and Nine-Signal Scorecard",
        ],
      }),
      JSON.stringify({
        futureDate: "2027-12-31",
        revenue: "Buy right and buy more, sell faster, and increase margins",
        profit: "Q4 2026 Gross Profit target $2.75M; 2027 plan set Jan 6-7",
        measurables: "Nine-Signal Scorecard live weekly; Lot team SLAs live",
        goals: [
          "Hire and onboard full-time Integrator",
          "Launch in-house financing commitment with banking partner",
          "Launch Sell Your Bus marketplace business plan (Q1 2027)",
          "Establish standing Irresistible Offer & warranty program",
        ],
      }),
    ],
  );

  // Accountability Chart (from Accountability Chart tab)
  const sVisionary = (
    await sql<{ id: number }>(
      `insert into accountability_seats (parent_seat_id, title, owner_id, roles, sort_order)
       values (null, 'Visionary', $1, $2::jsonb, 1) returning id`,
      [
        isaac,
        JSON.stringify([
          "Make the company more valuable",
          "Simplifying systems & focus on the right things",
          "Hiring / Right People Right Seats (RPRS)",
          "M&A / strategic growth",
          "Communicating the vision and value",
        ]),
      ],
    )
  )[0].id;

  const sIntegrator = (
    await sql<{ id: number }>(
      `insert into accountability_seats (parent_seat_id, title, owner_id, roles, sort_order)
       values ($1, 'Integrator (Interim — Hiring)', $2, $3::jsonb, 1) returning id`,
      [
        sVisionary,
        isaac,
        JSON.stringify([
          "Leadership, Management, Accountability (LMA)",
          "P&L / profitability",
          "New business lines",
          "Partnerships",
          "Special projects",
        ]),
      ],
    )
  )[0].id;

  await sql(
    `insert into accountability_seats (parent_seat_id, title, owner_id, roles, sort_order) values
     ($1, 'Sales', $2, $3::jsonb, 1),
     ($1, 'Marketing', $4, $5::jsonb, 2),
     ($1, 'Operations', $6, $7::jsonb, 3),
     ($1, 'Technology', $8, $9::jsonb, 4),
     ($1, 'Internal Operations (Interim)', $10, $11::jsonb, 5)`,
    [
      sIntegrator,
      george,
      JSON.stringify([
        "Account management & business development",
        "Channel partnerships & seller relationship management",
        "Find inventory",
        "Outbound (targeted & marketing)",
        "Sal: Sales Manager (1:1s, pipeline reviews, sales workflow)",
      ]),
      corey,
      JSON.stringify([
        "Brand awareness & brand",
        "Juicy lead generation",
        "Lifecycle marketing",
        "Merchandising",
      ]),
      darius,
      JSON.stringify([
        "Procurement & purchasing",
        "Vehicle transportation & production",
        "Post-sale management",
        "Inventory management & inspections / QC",
        "Supply chain",
      ]),
      neal,
      JSON.stringify([
        "IT stack & security",
        "Secure information self-service",
        "Data & engineering",
        "Information visibility and access",
        "Info services & RevOps",
      ]),
      isaac,
      JSON.stringify([
        "People management",
        "Finance",
        "Legal",
        "Admin",
      ]),
    ],
  );

  // Rocks (Q4 2026 — due Jan 6, 2027, from Rocks tab)
  const rockSeeds = [
    {
      quarter,
      title: "Present an irresistible offer to every at-risk deal and track success",
      owner_id: george,
      is_company_rock: true,
      status: "off_track",
      measurable_outcome: "Findings report delivered to leadership by Jan 6 on 2-3 irresistible offers tested to double conversion.",
      milestones: [
        { text: "Define at-risk deal criteria & pull list", done: true },
        { text: "Send warrantiable bus groups (~5) to Corey", done: false },
        { text: "Deliver findings report by Jan 6", done: false },
      ],
      due_date: "2027-01-06",
    },
    {
      quarter,
      title: "Hire an Integrator with an onboarding plan",
      owner_id: isaac,
      is_company_rock: true,
      status: "on_track",
      measurable_outcome: "Someone in seat by Jan 6 with onboarding plan; search active with recruiter.",
      milestones: [
        { text: "Complete leadership interviews", done: true },
        { text: "Finalize offer terms & references", done: false },
      ],
      due_date: "2027-01-06",
    },
    {
      quarter,
      title: "Sell 15 of the 65, 180-day aged inventory (as of Nov 1)",
      owner_id: corey,
      is_company_rock: true,
      status: "on_track",
      measurable_outcome: "15+ of the original 65 aged units (180+ days) sold; keep momentum through Jan 6.",
      milestones: [
        { text: "Sell first 9 aged units", done: true },
        { text: "Hit 15-unit floor & reframe ongoing metric", done: true },
      ],
      due_date: "2027-01-06",
    },
    {
      quarter,
      title: "Have an onboarding commitment from a bank that lets us offer financing ourselves",
      owner_id: isaac,
      is_company_rock: true,
      status: "on_track",
      measurable_outcome: "Signed bank onboarding commitment for in-house financing (leasing secondary).",
      milestones: [
        { text: "TopMark Financial intro & lender outreach", done: true },
        { text: "Book lender calls (Northpoint, Atlantic Union)", done: true },
        { text: "Secure onboarding commitment", done: false },
      ],
      due_date: "2027-01-06",
    },
    {
      quarter,
      title: "Ship Story Guide updates to entire website that increase conversion",
      owner_id: corey,
      is_company_rock: false,
      status: "on_track",
      measurable_outcome: "Story Guide updates live sitewide (including VDPs) lifting conversion.",
      milestones: [{ text: "Sitewide updates shipped except VDPs", done: true }],
      due_date: "2027-01-06",
    },
    {
      quarter,
      title: "Standup an email engine that sends to all engaged recipients",
      owner_id: corey,
      is_company_rock: false,
      status: "on_track",
      measurable_outcome: "Define 'engaged recipient' and launch automated email engine.",
      milestones: [{ text: "Clarify blockers & define engaged recipient", done: false }],
      due_date: "2027-01-06",
    },
    {
      quarter,
      title: "Generate 2x more multi bus buyer deals",
      owner_id: corey,
      is_company_rock: false,
      status: "on_track",
      measurable_outcome: "38+ multi-bus deals created (2x Q3 baseline of 19); 66 created as of Nov 20.",
      milestones: [{ text: "Surpass 38+ multi-bus deals target", done: true }],
      due_date: "2027-01-06",
    },
    {
      quarter,
      title: "Pricing model, depreciation model, valuation model",
      owner_id: neal,
      is_company_rock: false,
      status: "on_track",
      measurable_outcome: "Pricing, depreciation, and valuation models delivered for leadership.",
      milestones: [{ text: "Model build in progress with Darius & George", done: true }],
      due_date: "2027-01-06",
    },
    {
      quarter,
      title: "Who owns the various market shares of our industry; any learnings",
      owner_id: isaac,
      is_company_rock: false,
      status: "off_track",
      measurable_outcome: "Market share analysis completed by Jan 6 (convert to to-do at Q1 reset).",
      milestones: [],
      due_date: "2027-01-06",
    },
    {
      quarter,
      title: "Chain of command / management clarity",
      owner_id: isaac,
      is_company_rock: false,
      status: "on_track",
      measurable_outcome: "Updated Accountability Chart and Jira task visibility adopted.",
      milestones: [{ text: "Second-tier Accountability Chart drafted", done: true }],
      due_date: "2027-01-06",
    },
    {
      quarter,
      title: "Merchandising clean-up",
      owner_id: george,
      is_company_rock: false,
      status: "on_track",
      measurable_outcome: "10-step merchandising handoff documented for Tyrone; lift sales-ready rate.",
      milestones: [{ text: "Define 10-step handoff for inventory merchandiser", done: false }],
      due_date: "2027-01-06",
    },
    {
      quarter,
      title: "Lot team SLAs defined, measured, and live - by Jan 6",
      owner_id: darius,
      is_company_rock: false,
      status: "on_track",
      measurable_outcome: "SLA targets agreed and tracked for receiving, photos, inspection, recon, and lot count.",
      milestones: [{ text: "Gold-standard inventory dashboard started", done: true }],
      due_date: "2027-01-06",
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

  // Scorecard Metrics (5 Q4 2026 KPIs from Scorecard tab, as of Dec 8, 2026)
  const metricSeeds = [
    {
      name: "High-intent visitors + hot leads (each person once)",
      owner_id: corey,
      op: ">=",
      goal: 26464,
      unit: "leads",
      series: [2100, 4200, 6400, 8600, 10800, 13000, 14900, 16860, 18271, 19800, 21100, 22200, 23161],
    },
    {
      name: "Purchase inquiries (called or filled in a form)",
      owner_id: corey,
      op: ">=",
      goal: 1654,
      unit: "inquiries",
      series: [210, 420, 650, 890, 1120, 1350, 1580, 1810, 2010, 2200, 2380, 2520, 2666],
    },
    {
      name: "Closed-won deals with a bus from first inventory proposal",
      owner_id: george,
      op: ">=",
      goal: 9,
      unit: "deals",
      series: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 11, 12],
    },
    {
      name: "Gross profit vs $2.75M target",
      owner_id: george,
      op: ">=",
      goal: 2035275,
      unit: "$",
      series: [190000, 380000, 570000, 760000, 950000, 1180000, 1400000, 1650000, 1890000, 2010000, 2120000, 2230000, 2342567],
    },
    {
      name: "New SQLs from returning customers + referred first-time buyers",
      owner_id: sal,
      op: ">=",
      goal: 11,
      unit: "SQLs",
      series: [2, 3, 5, 6, 8, 9, 11, 12, 13, 15, 17, 19, 21],
    },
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

  // Issues (Short-Term Priority + Long-Term from Issues tabs)
  const shortTermIssues = [
    {
      title: "Uncategorized expense-channel transactions end up on the EOM questions sheet",
      description: "12/7 (#leadership, Darius): accounting has no visibility on spend. Related: Vendor spend on repairs and shipping.",
      rank: 1,
      owner_id: darius,
      source: "slack",
    },
    {
      title: "Sell Your Bus submissions get no follow-up",
      description: "12/7 (#leadership, Corey): submissions route to George but nobody acts on them. ~90% of form fills complete the whole form.",
      rank: 2,
      owner_id: corey,
      source: "slack",
    },
    {
      title: "Website conversion rate",
      description: "12/8 (#leadership, Isaac): Website conversion rate — is the 9-signal scorecard ready? Q4 Scorecard Dec 8: 2.38% of lead sessions.",
      rank: 3,
      owner_id: isaac,
      source: "slack",
    },
    {
      title: "Vendor spend on repairs and shipping: no price checks; outsourced labor at $160/hr",
      description: "Paying $160/hr for mechanical labor plus marked-up parts and supplies. Evaluate hiring a working service manager in-house.",
      rank: 4,
      owner_id: george,
      source: "manual",
    },
    {
      title: "Prioritize the 2027 Information projects",
      description: "12/7 (#leadership, Neal): list coming by end of week; leadership to add, cut, and rank projects.",
      rank: 5,
      owner_id: neal,
      source: "slack",
    },
    {
      title: "Repeat customers aren't a system (Parked)",
      description: "Referral program is a sleeping giant; need a repeatable process for referrals and repeat buyers.",
      rank: 6,
      owner_id: corey,
      source: "manual",
    },
    {
      title: "Search and data gaps: reps can't find buses to sell (Parked)",
      description: "Drives KPI #3. Buyable match rate is 15.4%; need sales education and clearer dashboard search.",
      rank: 7,
      owner_id: george,
      source: "scorecard",
    },
    {
      title: "The team works from different numbers — no single source of truth (Parked)",
      description: "HubSpot shows 47 closed-won deals vs 28 paid in full; HubSpot and Micro21 profit estimates differ.",
      rank: 8,
      owner_id: neal,
      source: "manual",
    },
    {
      title: "Email deliverability: customers find our emails in spam (Parked)",
      description: "Dec 7 Irresistible Offer session: reps hear it daily. Treat as urgent.",
      rank: 9,
      owner_id: corey,
      source: "manual",
    },
    {
      title: "Company Rock 1 off track: irresistible offer findings report (Parked)",
      description: "Off track at Dec 1 Rock review; flagged for IDS.",
      rank: 10,
      owner_id: george,
      source: "manual",
    },
    {
      title: "Tracking finance deals and dealer participation",
      description: "12/10: how to track funding sources and expected revenue.",
      rank: 11,
      owner_id: george,
      source: "manual",
    },
  ];

  let firstIssueId: number | null = null;
  for (const iss of shortTermIssues) {
    const row = (
      await sql<{ id: number }>(
        `insert into issues (title, description, scope, priority_rank, owner_id, status, source)
         values ($1, $2, 'short_term', $3, $4, 'open', $5) returning id`,
        [iss.title, iss.description, iss.rank, iss.owner_id, iss.source],
      )
    )[0];
    if (firstIssueId === null) firstIssueId = row.id;
  }

  const longTermIssues = [
    { title: "Irresistible offer (as a standing program)", description: "Company Rock 1 covers at-risk deals this quarter; evaluate standing offer program.", owner_id: george },
    { title: "Guarantees", description: "Evaluate customer guarantees for Vision Building Part 2.", owner_id: isaac },
    { title: "Trust and reviews", description: "Systematize customer reviews and social proof.", owner_id: corey },
    { title: "Data (broad)", description: "Long-term data architecture and single source of truth.", owner_id: neal },
    { title: "Leasing products for customers", description: "Secondary to in-house financing (Rock 4).", owner_id: isaac },
    { title: "Shop software to track repairs and estimates", description: "Evaluate shop management software for repairs and estimates.", owner_id: darius },
    { title: "Change management methodology", description: "Standardize how operational changes roll out across the company.", owner_id: isaac },
    { title: "Whole leadership team learns the chart of accounts", description: "Moved from Isaac's individual Rocks on Nov 9.", owner_id: isaac },
    { title: "Planning for 2027", description: "Buy right and buy more, sell faster, increase margins, new products and revenue streams.", owner_id: isaac },
    { title: "Head of Financing & Capital seat", description: "Separate from Integrator/ops seat; banking relationships, floor plan, capital raising.", owner_id: isaac },
    { title: "How do we guarantee a quality market in the used bus market?", description: "Long-term quality standard for used bus inventory.", owner_id: darius },
    { title: "Vehicle Acquisition as its own (sixth) leadership seat in 2027", description: "Acquisition is an operations/supply function; George holds temporarily.", owner_id: darius },
    { title: "Warrantied products as a differentiator", description: "Buyers want peace of mind; candidate for 3 Uniques / Guarantee on Jan 6.", owner_id: george },
  ];

  for (let i = 0; i < longTermIssues.length; i++) {
    const lt = longTermIssues[i];
    await sql(
      `insert into issues (title, description, scope, priority_rank, owner_id, status, source)
       values ($1, $2, 'long_term', $3, $4, 'open', 'manual')`,
      [lt.title, lt.description, i + 1, lt.owner_id],
    );
  }

  // L10 Meetings history (from L10 Playbook tab)
  const lastMeetingId = (
    await sql<{ id: number }>(
      `insert into l10_meetings (meeting_date, facilitator_id, segue_notes, headlines, rating_scores, avg_rating, status, summary_json)
       values ($1, $2, $3, $4, $5::jsonb, 8.8, 'completed', $6::jsonb) returning id`,
      [
        weeks[weeks.length - 2],
        isaac,
        "Speaking order: Isaac -> George -> Neal -> Corey -> Darius. Personal & business good news.",
        "Corey: Talked to Wells, Chase and Citi; progress with Wells & Citi. Sal formally in Sales Manager seat.",
        JSON.stringify([
          { member: "Isaac", score: 9 },
          { member: "George", score: 8.5 },
          { member: "Neal", score: 9 },
          { member: "Corey", score: 8.5 },
          { member: "Darius", score: 9 },
        ]),
        JSON.stringify({ issuesSolved: 4, todosCreated: 7 }),
      ],
    )
  )[0].id;

  // Active To-Dos (from To-Dos tab, 12/15)
  const todoSeeds = [
    { title: "Work the at-risk deal list, starting with Liam's stalled deals (George calls, rep listens)", owner_id: george, due: "2026-12-01", done: false },
    { title: "Send the warrantiable bus groups (~5) to Corey", owner_id: george, due: "2026-12-11", done: true },
    { title: "Make offer thumbnails for the warrantiable groups and A/B test them", owner_id: corey, due: "2026-12-15", done: false },
    { title: "Train the sales team on the warranty product", owner_id: george, due: "2026-12-14", done: false },
    { title: "Review the financing flow and move away from JR Capital", owner_id: george, due: "2026-12-15", done: false },
    { title: "Write the 10-step merchandising handoff for the new inventory merchandiser (Tyrone)", owner_id: george, due: "2026-12-15", done: false },
    { title: "Finalize the new aged-inventory (180+ day) Rock metric", owner_id: corey, due: "2026-12-15", done: false },
    { title: "Put the Nine-Signal Scorecard in this tracker with the first week of data", owner_id: neal, due: "2026-12-07", done: true },
    { title: "Send Neal feedback on the SLAs and measures you own (Nine-Signal doc)", owner_id: isaac, due: "2026-12-03", done: true },
    { title: "Update the master Accountability Chart with the Vision Building edits", owner_id: darius, due: "2026-12-07", done: true },
    { title: "Draft the Sell Your Bus marketplace business plan (Q1 2027) and share with the team", owner_id: isaac, due: "2026-12-31", done: false },
    { title: "Prepare for Vision Building Part 2 (3-Year Picture, 1-Year Plan, Q1 Rocks)", owner_id: isaac, due: "2027-01-06", done: false },
    { title: "Run the People Analyzer on your full team against D.R.E.A.M.", owner_id: isaac, due: "2027-01-06", done: false },
    { title: "Read Traction before Vision Building Day 1 (parked)", owner_id: isaac, due: "2026-12-31", done: false },
    { title: "Set the deal-size threshold for when reps hand a deal to George (parked)", owner_id: sal, due: "2026-12-21", done: false },
  ];

  for (let i = 0; i < todoSeeds.length; i++) {
    const t = todoSeeds[i];
    await sql(
      `insert into todos (title, owner_id, due_date, completed, source_issue_id, l10_meeting_id)
       values ($1, $2, $3, $4, $5, $6)`,
      [t.title, t.owner_id, t.due, t.done, i === 0 ? firstIssueId : null, lastMeetingId],
    );
  }

  // People Analyzer (D.R.E.A.M. Core Values)
  for (const mId of memberIds) {
    await sql(
      `insert into people_reviews (member_id, quarter, core_value_ratings, gets_it, wants_it, capacity, notes)
       values ($1, $2, $3::jsonb, true, true, true, 'Bar: 3+ pluses, no minuses (D.R.E.A.M. Team).')`,
      [
        mId,
        quarter,
        JSON.stringify({
          Drive: "+",
          Reliability: "+",
          Execution: "+",
          Accountability: "+",
          Mastery: "+",
        }),
      ],
    );
  }

  // Core Processes
  await sql(
    `insert into core_processes (name, owner_id, description, steps, fba_score, last_audited_at) values
     ('Weekly L10 Operating Cadence', $1, 'Tuesdays 4:30-5:30 pm ET. Facilitator: Isaac, Secretary: Darius. Strictly on time.', $4::jsonb, 90, now()),
     ('Sales & Irresistible Offer Workflow', $2, 'Lead response, first inventory proposal, and at-risk deal warranty/offer follow-up.', $5::jsonb, 75, now()),
     ('Lot & Inventory Management SLAs', $3, 'Receiving, photos, inspection, recon, merchandising handoff, and lot count.', $6::jsonb, 80, now())`,
    [
      isaac,
      george,
      darius,
      JSON.stringify([
        "Roll in at 4:25 pm ET with tracker open on Darius's screen",
        "15 minutes of reporting only (Scorecard, Rocks, Headlines, To-Dos) — drop discussions down",
        "40 minutes of IDS on top 3 priority issues",
        "Conclude: read every new to-do, cascading messages, rate 1-10",
      ]),
      JSON.stringify([
        "Respond to inbound leads within 15 minutes",
        "Publish first inventory proposal via Sales Dashboard",
        "Escalate stalled high-dollar deals to Irresistible Offer workflow",
        "Log every action item on the right Jira board",
      ]),
      JSON.stringify([
        "Receive unit and complete initial inspection & QC",
        "Complete 10-step merchandising handoff for sales-ready listing",
        "Track aged inventory (180+ days) weekly",
        "Update post-sale delivery status for sales and marketing visibility",
      ]),
    ],
  );

  // Organizational Checkups (2 historical snapshots for Trends)
  const prevAnswers = [3, 4, 4, 3, 3, 3, 3, 4, 3, 4, 4, 3, 4, 4, 3, 3, 3, 3, 4, 4];
  const currAnswers = [4, 4, 4, 4, 4, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 3, 3, 4, 5, 4];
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
     ('2026-10-29', 'Isaac', $1::jsonb, $2, $3::jsonb),
     ('2026-12-02', 'Isaac', $4::jsonb, $5, $6::jsonb)`,
    [
      JSON.stringify(prevAnswers),
      prevAnswers.reduce((a, b) => a + b, 0),
      JSON.stringify(scoreComponents(prevAnswers)),
      JSON.stringify(currAnswers),
      currAnswers.reduce((a, b) => a + b, 0),
      JSON.stringify(scoreComponents(currAnswers)),
    ],
  );

  // Sample Ingested Signals (from BusesForSale.com #leadership & Irresistible Offer session)
  await sql(
    `insert into ingested_signals (source, title, raw_content, author, extracted_items, status) values
     ('granola', 'Granola Call: Dec 7 Irresistible Offer Session', 'Reviewed at-risk deals and warrantiable bus groups. George to send ~5 warrantiable groups to Corey by Dec 11 and train sales team on warranty product Dec 14. Reps also flagged customers finding our emails in spam.', 'George', $1::jsonb, 'pending'),
     ('slack', '#leadership: Dec 7-8 Priority Issues', 'Darius flagged uncategorized expense-channel transactions landing on EOM questions sheet. Corey flagged Sell Your Bus submissions routing to George with no follow-up. Isaac asked about website conversion rate and 9-signal scorecard readiness.', 'Darius', $2::jsonb, 'pending')`,
    [
      JSON.stringify([
        { type: "todo", title: "Send the warrantiable bus groups (~5) to Corey", owner: "George" },
        { type: "issue", title: "Email deliverability: customers find our emails in spam", owner: "Corey", scope: "short_term" },
      ]),
      JSON.stringify([
        { type: "issue", title: "Uncategorized expense-channel transactions end up on the EOM questions sheet", owner: "Darius", scope: "short_term" },
        { type: "issue", title: "Sell Your Bus submissions get no follow-up", owner: "Corey", scope: "short_term" },
      ]),
    ],
  );

  await ensureIntegrationDefaults();
  return { seeded: true };
}
