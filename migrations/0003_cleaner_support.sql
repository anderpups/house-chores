ALTER TABLE chores ADD COLUMN done_by_cleaner INTEGER NOT NULL DEFAULT 0;
ALTER TABLE chores ADD COLUMN last_completed_by_cleaner INTEGER NOT NULL DEFAULT 0;
ALTER TABLE completions ADD COLUMN completed_by_cleaner INTEGER NOT NULL DEFAULT 0;
ALTER TABLE completions ADD COLUMN prev_last_completed_by_cleaner INTEGER NOT NULL DEFAULT 0;
