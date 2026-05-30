-- Performance indexes for foreign keys and frequently-queried columns.
-- Run once: psql $DATABASE_URL -f this file

CREATE INDEX IF NOT EXISTS "IDX_files_projectId"
  ON files (project_id);

CREATE INDEX IF NOT EXISTS "IDX_messages_projectId_createdAt"
  ON messages (project_id, created_at);

CREATE INDEX IF NOT EXISTS "IDX_projects_userId_deletedAt"
  ON projects (user_id, deleted_at);

CREATE INDEX IF NOT EXISTS "IDX_projects_deletedAt"
  ON projects (deleted_at);

CREATE INDEX IF NOT EXISTS "IDX_projects_updatedAt"
  ON projects (updated_at);
