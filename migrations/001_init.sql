-- Core EOS + Planning & Health + Integrations + AI schema

create table if not exists team_members (
  id serial primary key,
  sub text unique,
  name text not null,
  email text not null default '',
  role_title text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists vto (
  id integer primary key default 1,
  company_name text not null default 'Our Company',
  core_values jsonb not null default '[]'::jsonb,
  core_focus_purpose text not null default '',
  core_focus_niche text not null default '',
  ten_year_target text not null default '',
  marketing_strategy jsonb not null default '{}'::jsonb,
  three_year_picture jsonb not null default '{}'::jsonb,
  one_year_plan jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text not null default ''
);

create table if not exists accountability_seats (
  id serial primary key,
  parent_seat_id integer references accountability_seats(id) on delete set null,
  title text not null,
  owner_id integer references team_members(id) on delete set null,
  roles jsonb not null default '[]'::jsonb,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists rocks (
  id serial primary key,
  quarter text not null,
  title text not null,
  owner_id integer references team_members(id) on delete set null,
  is_company_rock boolean not null default true,
  status text not null default 'on_track',
  measurable_outcome text not null default '',
  milestones jsonb not null default '[]'::jsonb,
  due_date text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_rocks_quarter on rocks(quarter);

create table if not exists scorecard_metrics (
  id serial primary key,
  name text not null,
  owner_id integer references team_members(id) on delete set null,
  goal_operator text not null default '>=',
  goal_value double precision not null default 0,
  unit text not null default '',
  sort_order integer not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists scorecard_entries (
  id serial primary key,
  metric_id integer not null references scorecard_metrics(id) on delete cascade,
  week_start text not null,
  value double precision not null,
  notes text not null default '',
  updated_at timestamptz not null default now(),
  unique(metric_id, week_start)
);

create index if not exists idx_scorecard_entries_week on scorecard_entries(week_start);

create table if not exists issues (
  id serial primary key,
  title text not null,
  description text not null default '',
  scope text not null default 'short_term',
  priority_rank integer not null default 99,
  owner_id integer references team_members(id) on delete set null,
  status text not null default 'open',
  resolution_notes text not null default '',
  source text not null default 'manual',
  created_at timestamptz not null default now(),
  solved_at timestamptz
);

create index if not exists idx_issues_scope_status on issues(scope, status);

create table if not exists l10_meetings (
  id serial primary key,
  meeting_date text not null,
  facilitator_id integer references team_members(id) on delete set null,
  segue_notes text not null default '',
  headlines text not null default '',
  rating_scores jsonb not null default '[]'::jsonb,
  avg_rating double precision,
  status text not null default 'in_progress',
  summary_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists todos (
  id serial primary key,
  title text not null,
  owner_id integer references team_members(id) on delete set null,
  due_date text not null default '',
  completed boolean not null default false,
  completed_at timestamptz,
  source_issue_id integer references issues(id) on delete set null,
  l10_meeting_id integer references l10_meetings(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists people_reviews (
  id serial primary key,
  member_id integer not null references team_members(id) on delete cascade,
  quarter text not null,
  core_value_ratings jsonb not null default '{}'::jsonb,
  gets_it boolean not null default true,
  wants_it boolean not null default true,
  capacity boolean not null default true,
  notes text not null default '',
  updated_at timestamptz not null default now(),
  unique(member_id, quarter)
);

create table if not exists core_processes (
  id serial primary key,
  name text not null,
  owner_id integer references team_members(id) on delete set null,
  description text not null default '',
  steps jsonb not null default '[]'::jsonb,
  fba_score integer not null default 0,
  notion_url text not null default '',
  last_audited_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists org_checkups (
  id serial primary key,
  taken_at text not null,
  taken_by text not null default '',
  answers jsonb not null default '[]'::jsonb,
  total_score integer not null default 0,
  component_scores jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists integration_configs (
  provider text primary key,
  settings jsonb not null default '{}'::jsonb,
  last_synced_at timestamptz,
  last_sync_status text not null default 'never',
  last_sync_message text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists ingested_signals (
  id serial primary key,
  source text not null,
  external_id text,
  title text not null,
  raw_content text not null default '',
  author text not null default '',
  occurred_at timestamptz not null default now(),
  extracted_items jsonb not null default '[]'::jsonb,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

create index if not exists idx_ingested_signals_status on ingested_signals(status);

create table if not exists l10_prep_briefs (
  id serial primary key,
  week_start text not null,
  brief_markdown text not null,
  highlights jsonb not null default '{}'::jsonb,
  suggested_issues jsonb not null default '[]'::jsonb,
  ai_provider text not null default 'heuristic',
  created_at timestamptz not null default now(),
  created_by text not null default ''
);

create table if not exists coach_messages (
  id serial primary key,
  session_id text not null default 'default',
  role text not null,
  content text not null,
  created_at timestamptz not null default now(),
  created_by text not null default ''
);
