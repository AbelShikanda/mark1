"""Move the historical default account/data into the PSE workspace.

This is intentionally a one-shot operator script, not part of the normal API.
It is idempotent: running it again only reports that the move is already done.

What it does
------------
1. Backs up the live SQLite database next to it under ``data/backups``.
2. Runs ``init_db()`` so the canonical ``targets`` tables and compatibility
   views exist before anything is moved.
3. Moves account #1 (the WhatsApp account that owns the real session) into
   workspace #3 (PSE) and renames it ``PrintShopELd``.
4. Re-scopes every owned row to workspace #3.
5. Merges any rows still attached to the empty PSE account (#3), then deletes
   that account. Account #1 keeps its id, session directory and app_meta keys.

Run from ``backend``::

    .\\venv\\Scripts\\python.exe migrate_pse.py
"""

from __future__ import annotations

import sqlite3
from datetime import datetime
from pathlib import Path

from config import DB_PATH, DATA_DIR
from db_logic import get_conn, init_db

SOURCE_ACCOUNT_ID = 1
TARGET_WORKSPACE_ID = 3
TARGET_ACCOUNT_LABEL = "PrintShopELd"
EMPTY_PSE_ACCOUNT_ID = 3

SCOPED_TABLES = (
    "products",
    "targets",
    "target_collections",
    "clients",
    "campaigns",
    "campaign_posts",
    "client_batches",
    "schedules",
    "analytics",
    "campaign_runs",
    "campaign_run_targets",
    "campaign_run_events",
    "group_messages",
    "group_link_vault",
    "market_reports",
    "logs",
)


def backup_database() -> Path:
    backup_dir = Path(DATA_DIR) / "backups"
    backup_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    destination = backup_dir / f"marketing-before-pse-{stamp}.db"
    source = sqlite3.connect(str(DB_PATH), timeout=30)
    target = sqlite3.connect(str(destination))
    try:
        source.backup(target)
    finally:
        target.close()
        source.close()
    return destination


def _table_has_column(conn, table: str, column: str) -> bool:
    return any(row["name"] == column for row in conn.execute(f"PRAGMA table_info({table})"))


def _count(conn, table: str, where: str, params=()) -> int:
    return int(conn.execute(f"SELECT COUNT(*) AS c FROM {table} WHERE {where}", params).fetchone()["c"])


def main() -> None:
    backup = backup_database()
    print(f"Backup: {backup}")

    init_db()
    conn = get_conn()
    try:
        workspace = conn.execute(
            "SELECT id, name FROM workspaces WHERE id = ?", (TARGET_WORKSPACE_ID,)
        ).fetchone()
        if not workspace:
            conn.execute(
                "INSERT INTO workspaces (id, name, slug) VALUES (?, 'PSE', 'pse')",
                (TARGET_WORKSPACE_ID,),
            )
            conn.commit()
            print(f"Created workspace #{TARGET_WORKSPACE_ID} (PSE)")

        account = conn.execute(
            "SELECT id, label, workspace_id FROM accounts WHERE id = ?",
            (SOURCE_ACCOUNT_ID,),
        ).fetchone()
        if not account:
            raise SystemExit(f"Account #{SOURCE_ACCOUNT_ID} was not found; aborting.")

        # Merge any accidental rows on the empty PSE account before deleting it.
        if account and EMPTY_PSE_ACCOUNT_ID != SOURCE_ACCOUNT_ID:
            empty = conn.execute(
                "SELECT id FROM accounts WHERE id = ?", (EMPTY_PSE_ACCOUNT_ID,)
            ).fetchone()
            if empty:
                for table in SCOPED_TABLES:
                    if not _table_has_column(conn, table, "account_id"):
                        continue
                    conn.execute(
                        f"UPDATE {table} SET account_id = ?, workspace_id = ? "
                        "WHERE account_id = ?",
                        (SOURCE_ACCOUNT_ID, TARGET_WORKSPACE_ID, EMPTY_PSE_ACCOUNT_ID),
                    )
                conn.execute(
                    "DELETE FROM account_connection_state WHERE account_id = ?",
                    (EMPTY_PSE_ACCOUNT_ID,),
                )
                conn.execute("DELETE FROM accounts WHERE id = ?", (EMPTY_PSE_ACCOUNT_ID,))
                print(f"Merged and deleted empty PSE account #{EMPTY_PSE_ACCOUNT_ID}")

        conn.execute(
            "UPDATE accounts SET label = ?, workspace_id = ?, updated_at = datetime('now') "
            "WHERE id = ?",
            (TARGET_ACCOUNT_LABEL, TARGET_WORKSPACE_ID, SOURCE_ACCOUNT_ID),
        )

        moved = {}
        for table in SCOPED_TABLES:
            if not _table_has_column(conn, table, "account_id"):
                continue
            before = _count(conn, table, "account_id = ? AND workspace_id IS NOT ?", (SOURCE_ACCOUNT_ID, TARGET_WORKSPACE_ID))
            conn.execute(
                f"UPDATE {table} SET workspace_id = ? WHERE account_id = ?",
                (TARGET_WORKSPACE_ID, SOURCE_ACCOUNT_ID),
            )
            if before:
                moved[table] = before

        # Ensure the account's session/meta remain attached to the same id.
        state = conn.execute(
            "SELECT COUNT(*) AS c FROM account_connection_state WHERE account_id = ?",
            (SOURCE_ACCOUNT_ID,),
        ).fetchone()
        if not state or int(state["c"]) == 0:
            conn.execute(
                "INSERT OR IGNORE INTO account_connection_state (account_id, state) VALUES (?, 'stopped')",
                (SOURCE_ACCOUNT_ID,),
            )

        conn.commit()

        print(f"Moved account #{SOURCE_ACCOUNT_ID} to workspace #{TARGET_WORKSPACE_ID} ({workspace['name'] if workspace else 'PSE'})")
        print(f"Renamed account to {TARGET_ACCOUNT_LABEL!r}")
        for table, count in moved.items():
            print(f"  {table}: {count} row(s) re-scoped")
        print("Done. Account #1 keeps its id, WhatsApp session and metadata keys.")
    finally:
        conn.close()


if __name__ == "__main__":
    main()
