-- Record verified copies; old objects stay in the legacy store until explicitly retired.
CREATE TABLE IF NOT EXISTS private_blob_migration (
  file_id TEXT PRIMARY KEY,
  old_url TEXT NOT NULL,
  private_url TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  retired_at TEXT
);
