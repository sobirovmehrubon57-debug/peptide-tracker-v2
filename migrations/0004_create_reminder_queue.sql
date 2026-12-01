CREATE TABLE reminder_queue (
  telegram_user_id TEXT NOT NULL,
  injection_id TEXT NOT NULL,
  scheduled_at_ms INTEGER NOT NULL,
  notify_at_ms INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sending', 'sent', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  lease_until_ms INTEGER,
  sent_at_ms INTEGER,
  last_error TEXT,
  updated_at_ms INTEGER NOT NULL,
  PRIMARY KEY (telegram_user_id, injection_id)
);

CREATE INDEX idx_reminder_queue_due
  ON reminder_queue (status, notify_at_ms, lease_until_ms);
