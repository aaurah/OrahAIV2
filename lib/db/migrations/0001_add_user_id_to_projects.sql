-- Add user_id column to projects table for per-user ownership scoping.
-- Run once: psql $DATABASE_URL -f this file
ALTER TABLE projects ADD COLUMN IF NOT EXISTS user_id TEXT REFERENCES users(id) ON DELETE SET NULL;
