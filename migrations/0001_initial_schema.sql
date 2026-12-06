PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  avatar_color TEXT NOT NULL DEFAULT '#0d9488',
  name_confirmed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS chores (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
  is_full_day INTEGER NOT NULL DEFAULT 0 CHECK (is_full_day IN (0, 1)),
  frequency_value INTEGER NOT NULL CHECK (frequency_value > 0),
  frequency_unit TEXT NOT NULL CHECK (frequency_unit IN ('days', 'weeks', 'months', 'years')),
  last_completed_at TEXT,
  last_completed_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  last_completed_by_both INTEGER NOT NULL DEFAULT 0 CHECK (last_completed_by_both IN (0, 1)),
  next_due_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_chores_next_due_at ON chores(next_due_at);

CREATE TABLE IF NOT EXISTS chore_pairings (
  chore_a_id TEXT NOT NULL REFERENCES chores(id) ON DELETE CASCADE,
  chore_b_id TEXT NOT NULL REFERENCES chores(id) ON DELETE CASCADE,
  PRIMARY KEY (chore_a_id, chore_b_id),
  CHECK (chore_a_id < chore_b_id)
);

CREATE INDEX IF NOT EXISTS idx_chore_pairings_b ON chore_pairings(chore_b_id);

CREATE TABLE IF NOT EXISTS completions (
  id TEXT PRIMARY KEY,
  chore_id TEXT NOT NULL REFERENCES chores(id) ON DELETE CASCADE,
  completed_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  completed_by_both INTEGER NOT NULL DEFAULT 0 CHECK (completed_by_both IN (0, 1)),
  completed_at TEXT NOT NULL,
  prev_last_completed_at TEXT,
  prev_last_completed_by_user_id TEXT,
  prev_last_completed_by_both INTEGER NOT NULL DEFAULT 0,
  prev_next_due_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_completions_completed_at ON completions(completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_completions_chore_id ON completions(chore_id, completed_at DESC);
