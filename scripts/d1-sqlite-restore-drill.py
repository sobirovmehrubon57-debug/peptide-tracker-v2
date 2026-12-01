#!/usr/bin/env python3
"""Synthetic SQLite migration/export/restore smoke test.

This is deliberately local-only. It never reads Wrangler credentials, calls
Cloudflare, connects to a remote D1 database, or uses production account data.
"""
from __future__ import annotations

import hashlib
import json
import sqlite3
import tempfile
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
MIGRATIONS = (
    ROOT / "migrations" / "0001_create_user_state.sql",
    ROOT / "migrations" / "0002_add_user_state_deleted_at.sql",
    ROOT / "migrations" / "0003_create_private_analytics.sql",
    ROOT / "migrations" / "0004_create_reminder_queue.sql",
)
SYNTHETIC_ACTIVE_ID = "SYNTHETIC_TEST_ACCOUNT_ACTIVE"
SYNTHETIC_TOMBSTONE_ID = "SYNTHETIC_TEST_ACCOUNT_TOMBSTONE"
FIXED_NOW = 1_800_000_000


def fail(message: str) -> None:
    raise AssertionError(message)


def apply_migrations(connection: sqlite3.Connection) -> None:
    for migration in MIGRATIONS:
        connection.executescript(migration.read_text(encoding="utf-8"))


def integrity_check(connection: sqlite3.Connection) -> None:
    rows = connection.execute("PRAGMA integrity_check").fetchall()
    if rows != [("ok",)]:
        fail("SQLite integrity_check did not return ok")


def read_rows(connection: sqlite3.Connection) -> list[tuple]:
    return connection.execute(
        """
        SELECT telegram_user_id, payload_json, revision, updated_at, deleted_at
        FROM user_state
        ORDER BY telegram_user_id
        """
    ).fetchall()


def main() -> None:
    for migration in MIGRATIONS:
        if not migration.is_file():
            fail(f"Required migration missing: {migration.name}")

    with tempfile.TemporaryDirectory(prefix="peptide-tracker-d1-drill-") as temp_dir:
        source_path = Path(temp_dir) / "synthetic-source.sqlite"
        dump_path = Path(temp_dir) / "synthetic-backup.sql"
        restored_path = Path(temp_dir) / "synthetic-restored.sqlite"

        source = sqlite3.connect(source_path)
        try:
            apply_migrations(source)
            columns = {
                row[1] for row in source.execute("PRAGMA table_info(user_state)").fetchall()
            }
            required_columns = {
                "telegram_user_id", "payload_json", "revision", "updated_at", "deleted_at"
            }
            if not required_columns.issubset(columns):
                fail("Migrated schema is missing required user_state columns")

            payload = {
                "v": 4,
                "peptides": [],
                "injections": [{"id": "synthetic-entry-1", "status": "done"}],
                "settings": {"remindersEnabled": False, "reminderMinutesBefore": 0},
                "vials": [],
                "courses": [],
                "templates": [],
                "diary": [],
            }
            source.execute(
                """
                INSERT INTO user_state
                  (telegram_user_id, payload_json, revision, updated_at, deleted_at)
                VALUES (?, ?, ?, ?, NULL)
                """,
                (SYNTHETIC_ACTIVE_ID, json.dumps(payload, separators=(",", ":")), 7, FIXED_NOW),
            )
            source.execute(
                """
                INSERT INTO user_state
                  (telegram_user_id, payload_json, revision, updated_at, deleted_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (SYNTHETIC_TOMBSTONE_ID, "{}", 3, FIXED_NOW + 1, FIXED_NOW + 1),
            )
            source.execute(
                """
                INSERT INTO reminder_queue
                  (telegram_user_id, injection_id, scheduled_at_ms, notify_at_ms, status, attempts, updated_at_ms)
                VALUES (?, ?, ?, ?, 'pending', 0, ?)
                """,
                (SYNTHETIC_ACTIVE_ID, "synthetic-pending-entry", FIXED_NOW * 1000 + 60000,
                 FIXED_NOW * 1000 + 60000, FIXED_NOW * 1000),
            )
            source.commit()

            try:
                source.execute(
                    """
                    INSERT INTO user_state
                      (telegram_user_id, payload_json, revision, updated_at)
                    VALUES (?, ?, ?, ?)
                    """,
                    ("SYNTHETIC_INVALID_JSON", "{not-json", 1, FIXED_NOW),
                )
            except sqlite3.IntegrityError:
                pass
            else:
                fail("The payload_json JSON validity constraint accepted invalid JSON")

            before_rows = read_rows(source)
            if len(before_rows) != 2:
                fail("Synthetic fixture row count was not 2")
            reminder_columns = {
                row[1] for row in source.execute("PRAGMA table_info(reminder_queue)").fetchall()
            }
            if not {"telegram_user_id", "injection_id", "scheduled_at_ms", "notify_at_ms", "status"}.issubset(reminder_columns):
                fail("Reminder queue migration is missing required columns")
            if source.execute("SELECT COUNT(*) FROM reminder_queue").fetchone()[0] != 1:
                fail("Synthetic reminder queue row was not persisted")
            integrity_check(source)

            dump_text = "\n".join(source.iterdump()) + "\n"
            dump_bytes = dump_text.encode("utf-8")
            backup_sha256 = hashlib.sha256(dump_bytes).hexdigest()
            dump_path.write_bytes(dump_bytes)
        finally:
            source.close()

        restored = sqlite3.connect(restored_path)
        try:
            restored.executescript(dump_path.read_text(encoding="utf-8"))
            restored.commit()
            after_rows = read_rows(restored)
            if after_rows != before_rows:
                fail("Restored synthetic rows differ from the source snapshot")

            restored_columns = {
                row[1] for row in restored.execute("PRAGMA table_info(user_state)").fetchall()
            }
            if not required_columns.issubset(restored_columns):
                fail("Restored schema is missing required user_state columns")

            active = restored.execute(
                "SELECT payload_json, revision, deleted_at FROM user_state WHERE telegram_user_id = ?",
                (SYNTHETIC_ACTIVE_ID,),
            ).fetchone()
            if active is None or active[1] != 7 or active[2] is not None:
                fail("Active record revision/deleted state did not survive restore")
            parsed = json.loads(active[0])
            if parsed.get("v") != 4 or len(parsed.get("injections", [])) != 1:
                fail("Active synthetic JSON payload did not survive restore")

            tombstone = restored.execute(
                "SELECT payload_json, revision, deleted_at FROM user_state WHERE telegram_user_id = ?",
                (SYNTHETIC_TOMBSTONE_ID,),
            ).fetchone()
            if tombstone != ("{}", 3, FIXED_NOW + 1):
                fail("Tombstone payload/revision/timestamp did not survive restore")

            reminder = restored.execute(
                "SELECT telegram_user_id, injection_id, status FROM reminder_queue"
            ).fetchone()
            if reminder != (SYNTHETIC_ACTIVE_ID, "synthetic-pending-entry", "pending"):
                fail("Reminder queue row did not survive the isolated backup/restore")

            integrity_check(restored)
        finally:
            restored.close()

        print(
            "PASS: migrations applied; JSON constraint checked; synthetic SQL export "
            "and isolated restore round-tripped 2 rows (active + tombstone); "
            f"SHA-256={backup_sha256}; SQLite integrity_check=ok."
        )
        print(
            "LIMIT: local SQLite smoke drill only. This does not test Cloudflare D1, "
            "Wrangler permissions, remote export, Time Travel, or a production restore."
        )


if __name__ == "__main__":
    main()
