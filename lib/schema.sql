-- Source-of-record tables, loaded from the historical Attendee Dataset.
-- These represent what actually happened in CampusFest 2025 and are treated
-- as read-mostly history (the chatbot and dashboard both query them directly;
-- nothing here is a cache of a cache).

CREATE TABLE IF NOT EXISTS event (
  event_name TEXT PRIMARY KEY,
  history_start TEXT,
  history_end TEXT,
  event_starts_at TEXT,
  event_ends_at TEXT,
  timezone TEXT,
  currency TEXT
);

CREATE TABLE IF NOT EXISTS targets (
  effective_at TEXT PRIMARY KEY,
  identified_external_people_goal REAL,
  registration_goal REAL,
  unique_external_visitors_goal REAL,
  marketing_budget_inr REAL,
  target_version TEXT
);

-- campaigns is APP-OWNED (not read-only history): planned_budget_inr and status
-- are editable from the management tool. channel/owner/objective came from the
-- source dataset as the starting point; editing them here does not rewrite history.
CREATE TABLE IF NOT EXISTS campaigns (
  campaign_id TEXT PRIMARY KEY,
  campaign_name TEXT,
  channel TEXT,
  target_audience TEXT,
  objective TEXT,
  owner_name TEXT,
  owner_id TEXT,
  created_at TEXT,
  planned_start_at TEXT,
  planned_end_at TEXT,
  planned_budget_inr REAL,     -- editable: this cycle's approved budget for the channel
  status TEXT DEFAULT 'active' -- editable: active | paused | ended
);

CREATE TABLE IF NOT EXISTS daily_marketing (
  activity_id TEXT PRIMARY KEY,
  campaign_id TEXT,
  owner_id TEXT,
  activity_date TEXT,
  impressions REAL,
  clicks REAL,
  reported_reach REAL,
  landing_page_sessions REAL,
  registration_starts REAL,
  marketing_spend_inr REAL,
  platform TEXT
);

CREATE TABLE IF NOT EXISTS people (
  person_id TEXT PRIMARY KEY,
  person_name TEXT,
  person_type TEXT,
  first_seen_at TEXT,
  first_touch_source TEXT,
  first_campaign_id TEXT,
  owner_id TEXT
);

CREATE TABLE IF NOT EXISTS interactions (
  interaction_id TEXT PRIMARY KEY,
  person_id TEXT,
  campaign_id TEXT,
  owner_id TEXT,
  occurred_at TEXT,
  event_type TEXT,
  detail TEXT
);

CREATE TABLE IF NOT EXISTS registrations (
  registration_id TEXT PRIMARY KEY,
  person_id TEXT,
  campaign_id TEXT,
  owner_id TEXT,
  registered_at TEXT
);

CREATE TABLE IF NOT EXISTS registration_history (
  history_id TEXT PRIMARY KEY,
  registration_id TEXT,
  person_id TEXT,
  campaign_id TEXT,
  owner_id TEXT,
  effective_at TEXT,
  status TEXT
);

CREATE TABLE IF NOT EXISTS checkins (
  event_id TEXT PRIMARY KEY,
  person_id TEXT,
  registration_id TEXT,
  campaign_id TEXT,
  owner_id TEXT,
  occurred_at TEXT,
  result TEXT,
  verification TEXT,
  source TEXT
);

-- App-native management-tool tables (not from the source dataset).
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  campaign_id TEXT,
  owner_name TEXT,
  due_date TEXT,
  status TEXT DEFAULT 'todo', -- todo | in_progress | done | blocked
  priority TEXT DEFAULT 'medium', -- low | medium | high
  notes TEXT,
  source TEXT DEFAULT 'manual', -- manual | chatbot
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

-- Login accounts for fest team members. Not from the source dataset — created
-- and seeded on first use by lib/auth.ts (ensureAuthTables/seedDefaultUsersIfEmpty),
-- so there is no separate manual migration step to run against production.
CREATE TABLE IF NOT EXISTS users (
  username TEXT PRIMARY KEY,
  display_name TEXT,
  password_hash TEXT,
  password_salt TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

-- Who-did-what trail for financial/campaign changes (spend additions, planned
-- budget edits, status changes, reallocations — including ones the chatbot
-- proposes and the user confirms). id is autoincrement so "order by id desc"
-- is always correct chronological order, even for several changes within the
-- same second (e.g. a confirmed reallocation writes two rows back to back).
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT,
  username TEXT,
  action TEXT,
  campaign_id TEXT,
  campaign_name TEXT,
  detail TEXT
);

CREATE TABLE IF NOT EXISTS chat_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  question TEXT,
  answer TEXT,
  data_sufficient INTEGER,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_daily_campaign ON daily_marketing(campaign_id);
CREATE INDEX IF NOT EXISTS idx_daily_date ON daily_marketing(activity_date);
CREATE INDEX IF NOT EXISTS idx_interactions_person ON interactions(person_id);
CREATE INDEX IF NOT EXISTS idx_regs_person ON registrations(person_id);
CREATE INDEX IF NOT EXISTS idx_reghist_regid ON registration_history(registration_id);
CREATE INDEX IF NOT EXISTS idx_checkins_person ON checkins(person_id);
CREATE INDEX IF NOT EXISTS idx_tasks_campaign ON tasks(campaign_id);
