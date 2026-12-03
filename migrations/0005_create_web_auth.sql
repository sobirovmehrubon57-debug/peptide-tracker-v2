CREATE TABLE IF NOT EXISTS web_handoff_tickets (
  ticket_hash TEXT PRIMARY KEY NOT NULL,
  telegram_user_id TEXT NOT NULL,
  callback_query_id TEXT NOT NULL UNIQUE,
  created_at_ms INTEGER NOT NULL,
  expires_at_ms INTEGER NOT NULL,
  consumed_at_ms INTEGER
);

CREATE INDEX IF NOT EXISTS idx_web_handoff_user_created
  ON web_handoff_tickets (telegram_user_id, created_at_ms);

CREATE TABLE IF NOT EXISTS web_sessions (
  session_hash TEXT PRIMARY KEY NOT NULL,
  telegram_user_id TEXT NOT NULL,
  created_at_ms INTEGER NOT NULL,
  expires_at_ms INTEGER NOT NULL,
  revoked_at_ms INTEGER
);

CREATE INDEX IF NOT EXISTS idx_web_sessions_user
  ON web_sessions (telegram_user_id, expires_at_ms);
