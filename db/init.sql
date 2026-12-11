-- QRun database: 2 tables.
-- Runs automatically the first time the Postgres container starts.

-- A workspace = one team / one customer (tenant).
CREATE TABLE workspaces (
  id         SERIAL PRIMARY KEY,
  name       TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- A job = one "Run" click.
CREATE TABLE jobs (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id INT  NOT NULL REFERENCES workspaces(id),  -- which tenant owns it
  circuit      TEXT NOT NULL CHECK (circuit IN ('coin', 'bell', 'ghz')),
  shots        INT  NOT NULL CHECK (shots BETWEEN 1 AND 10000),
  status       TEXT NOT NULL DEFAULT 'queued'
               CHECK (status IN ('queued', 'running', 'done', 'failed')),
  result       JSONB,          -- e.g. {"00": 503, "11": 497}
  error        TEXT,           -- filled only when status = 'failed'
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  started_at   TIMESTAMPTZ,
  finished_at  TIMESTAMPTZ
);

-- History page asks: "jobs of workspace X, newest first".
-- This index makes that fast even with millions of jobs.
CREATE INDEX jobs_workspace_created_idx ON jobs (workspace_id, created_at DESC);

-- Two demo tenants.
INSERT INTO workspaces (name) VALUES ('team-a'), ('team-b');
