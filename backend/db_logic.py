import sqlite3
import re
from datetime import date
from typing import List
from config import DB_PATH, SESSION_DIR

def get_conn() -> sqlite3.Connection:
    # WAL + a generous busy timeout lets the scheduler, API requests and the
    # UI read/write at the same time without intermittent "database is locked"
    # failures (which used to surface as silent 500s in the dashboard).
    conn = sqlite3.connect(str(DB_PATH), timeout=30)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA busy_timeout = 30000")
    try:
        conn.execute("PRAGMA journal_mode = WAL")
    except sqlite3.OperationalError:
        pass
    conn.execute("PRAGMA synchronous = NORMAL")
    return conn

def _object_type(conn, name: str) -> str | None:
    row = conn.execute(
        "SELECT type FROM sqlite_master WHERE name = ? AND type IN ('table', 'view')",
        (name,),
    ).fetchone()
    return row["type"] if row else None


def _add_column_if_missing(conn, table: str, column: str, ddl: str) -> None:
    # Compatibility views (``groups``, ``group_batches``, …) expose the legacy
    # column names but cannot be altered. Only real tables need migrations.
    if _object_type(conn, table) != "table":
        return
    cols = [r["name"] for r in conn.execute(f"PRAGMA table_info({table})").fetchall()]
    if column not in cols:
        conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}")

_LEGACY_TARGET_TABLES = (
    "groups",
    "platform_targets",
    "group_batches",
    "group_batch_members",
    "campaign_group_batches",
)


def _backfill_scope(conn, tables, workspace_id: int, account_id: int) -> None:
    """Backfill NULL scope columns, but only on real tables (never views)."""
    for table in tables:
        if _object_type(conn, table) != "table":
            continue
        conn.execute(
            f"UPDATE {table} SET workspace_id = ?, account_id = ? "
            "WHERE workspace_id IS NULL OR account_id IS NULL",
            (workspace_id, account_id),
        )


def _create_target_views(conn) -> None:
    """Expose the old table names as read-only compatibility views.

    All writes now go through the canonical tables. The views keep the old
    endpoints, reports, and tests that read ``groups``/``group_batches``
    working while there is exactly one physical destination store.
    """
    if _object_type(conn, "groups") is None:
        conn.execute(
            """
            CREATE VIEW groups AS
            SELECT id, name, category, location, n, isPostedProductToday, link,
                   is_my_group, is_core, failures, is_active, total_misses,
                   is_silenced, silenced_at, silence_reason, last_missed_at,
                   last_success_at, workspace_id, account_id, updated_at
            FROM targets
            WHERE platform = 'whatsapp' AND kind = 'group'
            """
        )
    if _object_type(conn, "platform_targets") is None:
        conn.execute(
            """
            CREATE VIEW platform_targets AS
            SELECT id, workspace_id, account_id, platform, name, external_id,
                   kind, is_active, created_at, updated_at
            FROM targets
            WHERE NOT (platform = 'whatsapp' AND kind = 'group')
            """
        )
    if _object_type(conn, "group_batches") is None:
        conn.execute(
            """
            CREATE VIEW group_batches AS
            SELECT id, name, description, created_at, updated_at,
                   workspace_id, account_id
            FROM target_collections
            WHERE platform = 'whatsapp' AND kind = 'group'
            """
        )
    if _object_type(conn, "group_batch_members") is None:
        conn.execute(
            """
            CREATE VIEW group_batch_members AS
            SELECT collection_id AS batch_id, target_id AS group_id
            FROM target_collection_members
            """
        )
    if _object_type(conn, "campaign_group_batches") is None:
        conn.execute(
            """
            CREATE VIEW campaign_group_batches AS
            SELECT campaign_id, collection_id AS batch_id
            FROM campaign_target_collections
            """
        )


def _migrate_legacy_targets(conn, workspace_id: int, account_id: int) -> None:
    """One-time copy of groups/platform targets/batches into canonical tables."""
    if not any(_object_type(conn, table) == "table" for table in _LEGACY_TARGET_TABLES):
        _create_target_views(conn)
        return

    if _object_type(conn, "groups") == "table":
        conn.execute(
            """
            INSERT OR IGNORE INTO targets (
                id, workspace_id, account_id, platform, kind, name, category,
                location, n, isPostedProductToday, link, is_my_group, is_core,
                failures, is_active, total_misses, is_silenced, silenced_at,
                silence_reason, last_missed_at, last_success_at, created_at,
                updated_at
            )
            SELECT id, COALESCE(workspace_id, ?), COALESCE(account_id, ?),
                   'whatsapp', 'group', name, category, location,
                   COALESCE(n, 1), COALESCE(isPostedProductToday, 0), link,
                   COALESCE(is_my_group, 0), COALESCE(is_core, 0),
                   COALESCE(failures, 0), COALESCE(is_active, 1),
                   COALESCE(total_misses, 0), COALESCE(is_silenced, 0),
                   silenced_at, silence_reason, last_missed_at, last_success_at,
                   datetime('now'), NULL
            FROM groups
            """,
            (workspace_id, account_id),
        )

    if _object_type(conn, "platform_targets") == "table":
        rows = conn.execute("SELECT * FROM platform_targets").fetchall()
        for row in rows:
            platform = row["platform"] or "whatsapp"
            kind = row["kind"] or ("group" if platform == "whatsapp" else "page")
            duplicate = conn.execute(
                "SELECT id FROM targets WHERE COALESCE(account_id, ?) = ? "
                "AND platform = ? AND kind = ? AND lower(trim(name)) = lower(trim(?))",
                (account_id, int(row["account_id"] or account_id), platform, kind, row["name"]),
            ).fetchone()
            if duplicate:
                continue
            conn.execute(
                "INSERT INTO targets (workspace_id, account_id, platform, kind, name, "
                "external_id, is_active, created_at, updated_at) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')), ?)",
                (
                    int(row["workspace_id"] or workspace_id),
                    int(row["account_id"] or account_id),
                    platform,
                    kind,
                    row["name"],
                    row["external_id"],
                    1 if row["is_active"] is None else int(bool(row["is_active"])),
                    row["created_at"],
                    row["updated_at"],
                ),
            )

    if _object_type(conn, "group_batches") == "table":
        conn.execute(
            """
            INSERT OR IGNORE INTO target_collections (
                id, workspace_id, account_id, platform, kind, name, description,
                created_at, updated_at
            )
            SELECT id, COALESCE(workspace_id, ?), COALESCE(account_id, ?),
                   'whatsapp', 'group', name, description, created_at, updated_at
            FROM group_batches
            """,
            (workspace_id, account_id),
        )

    if _object_type(conn, "group_batch_members") == "table":
        conn.execute(
            """
            INSERT OR IGNORE INTO target_collection_members (collection_id, target_id)
            SELECT m.batch_id, m.group_id FROM group_batch_members m
            WHERE EXISTS (SELECT 1 FROM target_collections c WHERE c.id = m.batch_id)
              AND EXISTS (SELECT 1 FROM targets t WHERE t.id = m.group_id)
            """
        )

    if _object_type(conn, "campaign_group_batches") == "table":
        conn.execute(
            """
            INSERT OR IGNORE INTO campaign_target_collections (campaign_id, collection_id)
            SELECT cgb.campaign_id, cgb.batch_id FROM campaign_group_batches cgb
            WHERE EXISTS (SELECT 1 FROM campaigns c WHERE c.id = cgb.campaign_id)
              AND EXISTS (SELECT 1 FROM target_collections tc WHERE tc.id = cgb.batch_id)
            """
        )

    # Every single-target campaign becomes a canonical campaign_targets row.
    conn.execute(
        """
        INSERT OR IGNORE INTO campaign_targets (campaign_id, target_id)
        SELECT c.id, c.group_id FROM campaigns c
        WHERE c.group_id IS NOT NULL
          AND EXISTS (SELECT 1 FROM targets t WHERE t.id = c.group_id)
        """
    )

    # The old tables stay on disk as *_legacy. Nothing reads them after the
    # views below exist, so they are effectively an automatic backup.
    for legacy, backup in (
        ("groups", "groups_legacy"),
        ("platform_targets", "platform_targets_legacy"),
        ("group_batches", "group_batches_legacy"),
        ("group_batch_members", "group_batch_members_legacy"),
        ("campaign_group_batches", "campaign_group_batches_legacy"),
    ):
        if _object_type(conn, legacy) == "table":
            conn.execute(f"ALTER TABLE {legacy} RENAME TO {backup}")

    _create_target_views(conn)


def init_db() -> None:
    conn = get_conn()
    cur = conn.cursor()
    cur.executescript("""
    CREATE TABLE IF NOT EXISTS workspaces (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        slug TEXT UNIQUE,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT
    );
    CREATE TABLE IF NOT EXISTS accounts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        workspace_id INTEGER NOT NULL,
        platform TEXT NOT NULL,
        label TEXT NOT NULL,
        auth_mode TEXT NOT NULL DEFAULT 'mock',
        credentials_ref TEXT,
        session_dir TEXT,
        is_demo INTEGER DEFAULT 1,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT,
        FOREIGN KEY (workspace_id) REFERENCES workspaces(id)
    );
    -- Canonical publishing destinations. WhatsApp groups keep their historical
    -- ids so campaign_posts / campaign_run_targets / campaign_run_events keep
    -- pointing at the same rows after the legacy tables become views.
    CREATE TABLE IF NOT EXISTS targets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        workspace_id INTEGER,
        account_id INTEGER,
        platform TEXT NOT NULL DEFAULT 'whatsapp',
        kind TEXT NOT NULL DEFAULT 'group',
        name TEXT NOT NULL,
        external_id TEXT,
        category TEXT,
        location TEXT,
        n INTEGER DEFAULT 1,
        isPostedProductToday INTEGER DEFAULT 0,
        link TEXT,
        is_my_group INTEGER DEFAULT 0,
        is_core INTEGER DEFAULT 0,
        failures INTEGER DEFAULT 0,
        is_active INTEGER DEFAULT 1,
        total_misses INTEGER DEFAULT 0,
        is_silenced INTEGER DEFAULT 0,
        silenced_at TEXT,
        silence_reason TEXT,
        last_missed_at TEXT,
        last_success_at TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT
    );
    CREATE TABLE IF NOT EXISTS target_collections (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        workspace_id INTEGER,
        account_id INTEGER,
        platform TEXT NOT NULL DEFAULT 'whatsapp',
        kind TEXT NOT NULL DEFAULT 'group',
        name TEXT NOT NULL,
        description TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT
    );
    CREATE TABLE IF NOT EXISTS target_collection_members (
        collection_id INTEGER NOT NULL,
        target_id INTEGER NOT NULL,
        PRIMARY KEY (collection_id, target_id),
        FOREIGN KEY (collection_id) REFERENCES target_collections(id)
    );
    CREATE TABLE IF NOT EXISTS campaign_targets (
        campaign_id INTEGER NOT NULL,
        target_id INTEGER NOT NULL,
        PRIMARY KEY (campaign_id, target_id),
        FOREIGN KEY (campaign_id) REFERENCES campaigns(id)
    );
    CREATE TABLE IF NOT EXISTS campaign_target_collections (
        campaign_id INTEGER NOT NULL,
        collection_id INTEGER NOT NULL,
        PRIMARY KEY (campaign_id, collection_id),
        FOREIGN KEY (campaign_id) REFERENCES campaigns(id),
        FOREIGN KEY (collection_id) REFERENCES target_collections(id)
    );
    CREATE TABLE IF NOT EXISTS workspace_templates (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        workspace_id INTEGER NOT NULL,
        kind TEXT NOT NULL,
        name TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT
    );
    CREATE TABLE IF NOT EXISTS account_connection_state (
        account_id INTEGER PRIMARY KEY,
        state TEXT DEFAULT 'unknown',
        message TEXT,
        attempt INTEGER DEFAULT 0,
        max_attempts INTEGER,
        qr_visible INTEGER DEFAULT 0,
        next_retry_at TEXT,
        updated_at TEXT
    );
    CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        description TEXT,
        media_url TEXT,
        link TEXT,
        category TEXT,
        status TEXT DEFAULT 'isNotPosted',
        posted_at TEXT,
        last_posted_at TEXT,
        updated_at TEXT
    );
    CREATE TABLE IF NOT EXISTS clients (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        number TEXT NOT NULL,
        category TEXT,
        location TEXT,
        birthdays TEXT
    );
    CREATE TABLE IF NOT EXISTS campaigns (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        campaign_type TEXT NOT NULL,
        product_id INTEGER,
        group_id INTEGER,
        client_id INTEGER,
        my_group_link TEXT,
        scheduled_time TEXT,
        status TEXT DEFAULT 'isScheduledFor',
        rePost INTEGER DEFAULT 0,
        repeatPost INTEGER DEFAULT 0,
        frequency TEXT,
        repeat_day INTEGER,
        repeat_time TEXT,
        target_scope TEXT DEFAULT 'single',
        auto_product INTEGER DEFAULT 0,
        batch_size INTEGER DEFAULT 0,
        duration_minutes INTEGER DEFAULT 60,
        last_run_at TEXT,
        next_run_at TEXT,
        posts_sent INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS campaign_clients (
        campaign_id INTEGER NOT NULL,
        client_id INTEGER NOT NULL,
        PRIMARY KEY (campaign_id, client_id),
        FOREIGN KEY (campaign_id) REFERENCES campaigns(id)
    );
    CREATE TABLE IF NOT EXISTS client_batches (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        description TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT
    );
    CREATE TABLE IF NOT EXISTS client_batch_members (
        batch_id INTEGER NOT NULL,
        client_id INTEGER NOT NULL,
        PRIMARY KEY (batch_id, client_id),
        FOREIGN KEY (batch_id) REFERENCES client_batches(id)
    );
    CREATE TABLE IF NOT EXISTS schedules (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        campaign_id INTEGER NOT NULL,
        start_time TEXT NOT NULL,
        end_time TEXT NOT NULL,
        status TEXT DEFAULT 'active',
        FOREIGN KEY (campaign_id) REFERENCES campaigns(id)
    );
    CREATE TABLE IF NOT EXISTS campaign_posts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        campaign_id INTEGER,
        target_type TEXT,
        target_id INTEGER,
        target_name TEXT,
        posted_at TEXT DEFAULT (datetime('now')),
        status TEXT,
        FOREIGN KEY (campaign_id) REFERENCES campaigns(id)
    );
    CREATE TABLE IF NOT EXISTS logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        level TEXT DEFAULT 'info',
        message TEXT NOT NULL,
        source TEXT DEFAULT 'bot',
        created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS analytics (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        date TEXT NOT NULL,
        posts_sent INTEGER DEFAULT 0,
        groups_reached INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS app_meta (
        key TEXT PRIMARY KEY,
        value TEXT
    );
    CREATE TABLE IF NOT EXISTS campaign_runs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        campaign_id INTEGER NOT NULL,
        campaign_name TEXT,
        campaign_type TEXT,
        status TEXT DEFAULT 'starting',
        phase TEXT DEFAULT 'starting',
        product_id INTEGER,
        product_name TEXT,
        target_type TEXT,
        current_target_id INTEGER,
        current_target_name TEXT,
        total_targets INTEGER DEFAULT 0,
        processed INTEGER DEFAULT 0,
        sent INTEGER DEFAULT 0,
        failed INTEGER DEFAULT 0,
        skipped INTEGER DEFAULT 0,
        remaining INTEGER DEFAULT 0,
        cycle_complete INTEGER DEFAULT 0,
        skip_requested INTEGER DEFAULT 0,
        error TEXT,
        started_at TEXT DEFAULT (datetime('now')),
        finished_at TEXT,
        last_update TEXT
    );
    CREATE TABLE IF NOT EXISTS campaign_run_targets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        run_id INTEGER NOT NULL,
        campaign_id INTEGER NOT NULL,
        batch_no INTEGER,
        queue_index INTEGER,
        target_type TEXT,
        target_id INTEGER,
        target_name TEXT,
        source_name TEXT,
        status TEXT DEFAULT 'pending',
        attempts INTEGER DEFAULT 0,
        message TEXT,
        started_at TEXT,
        finished_at TEXT,
        UNIQUE(run_id, target_type, target_id)
    );
    CREATE INDEX IF NOT EXISTS idx_run_targets_run_status
        ON campaign_run_targets(run_id, status);
    CREATE TABLE IF NOT EXISTS campaign_run_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        run_id INTEGER,
        campaign_id INTEGER,
        level TEXT DEFAULT 'info',
        event_type TEXT,
        target_type TEXT,
        target_id INTEGER,
        target_name TEXT,
        message TEXT NOT NULL,
        created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_run_events_run_id
        ON campaign_run_events(run_id, id);
    CREATE TABLE IF NOT EXISTS group_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        group_id INTEGER,
        campaign_post_id INTEGER,
        run_id INTEGER,
        sender TEXT,
        text TEXT NOT NULL,
        captured_at TEXT DEFAULT (datetime('now')),
        intent TEXT DEFAULT 'unclassified',
        sentiment TEXT DEFAULT 'neutral',
        topics TEXT DEFAULT '[]',
        spam_flag INTEGER DEFAULT 0,
        reviewed INTEGER DEFAULT 0,
        FOREIGN KEY (group_id) REFERENCES groups(id),
        FOREIGN KEY (campaign_post_id) REFERENCES campaign_posts(id)
    );
    CREATE TABLE IF NOT EXISTS group_link_vault (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        normalized_link TEXT NOT NULL UNIQUE,
        source TEXT NOT NULL DEFAULT 'capture',
        group_id INTEGER,
        first_seen TEXT DEFAULT (datetime('now')),
        last_seen TEXT DEFAULT (datetime('now')),
        seen_count INTEGER DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS market_reports (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        period_start TEXT,
        period_end TEXT,
        generated_at TEXT DEFAULT (datetime('now')),
        body_json TEXT NOT NULL,
        summary_md TEXT,
        trigger TEXT DEFAULT 'manual'
    );
    CREATE INDEX IF NOT EXISTS idx_group_messages_post ON group_messages(campaign_post_id);
    CREATE INDEX IF NOT EXISTS idx_group_messages_group ON group_messages(group_id);
    CREATE INDEX IF NOT EXISTS idx_group_messages_captured ON group_messages(captured_at);
    CREATE TABLE IF NOT EXISTS bot_state (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        state TEXT DEFAULT 'unknown',
        message TEXT,
        attempt INTEGER DEFAULT 0,
        max_attempts INTEGER,
        qr_visible INTEGER DEFAULT 0,
        next_retry_at TEXT,
        updated_at TEXT
    );
    CREATE TABLE IF NOT EXISTS feedback (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL DEFAULT 'bug',
        severity TEXT NOT NULL DEFAULT 'medium',
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        steps TEXT,
        expected TEXT,
        actual TEXT,
        recommended TEXT,
        triage TEXT,
        screenshots TEXT DEFAULT '[]',
        status TEXT NOT NULL DEFAULT 'new',
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT
    );
    """)
    # ── Migrate existing databases: add any missing columns ──────────────
    _add_column_if_missing(conn, "products", "category", "TEXT")
    _add_column_if_missing(conn, "products", "status", "TEXT DEFAULT 'isNotPosted'")
    _add_column_if_missing(conn, "products", "posted_at", "TEXT")
    _add_column_if_missing(conn, "products", "last_posted_at", "TEXT")
    _add_column_if_missing(conn, "products", "description", "TEXT")
    _add_column_if_missing(conn, "products", "updated_at", "TEXT")
    _add_column_if_missing(conn, "groups", "category", "TEXT")
    _add_column_if_missing(conn, "groups", "location", "TEXT")
    _add_column_if_missing(conn, "groups", "n", "INTEGER DEFAULT 1")
    _add_column_if_missing(conn, "groups", "isPostedProductToday", "INTEGER DEFAULT 0")
    _add_column_if_missing(conn, "groups", "link", "TEXT")
    _add_column_if_missing(conn, "groups", "is_my_group", "INTEGER DEFAULT 0")
    _add_column_if_missing(conn, "groups", "is_core", "INTEGER DEFAULT 0")
    _add_column_if_missing(conn, "groups", "failures", "INTEGER DEFAULT 0")
    _add_column_if_missing(conn, "groups", "is_active", "INTEGER DEFAULT 1")
    _add_column_if_missing(conn, "groups", "total_misses", "INTEGER DEFAULT 0")
    _add_column_if_missing(conn, "groups", "is_silenced", "INTEGER DEFAULT 0")
    _add_column_if_missing(conn, "groups", "silenced_at", "TEXT")
    _add_column_if_missing(conn, "groups", "silence_reason", "TEXT")
    _add_column_if_missing(conn, "groups", "last_missed_at", "TEXT")
    _add_column_if_missing(conn, "groups", "last_success_at", "TEXT")
    _add_column_if_missing(conn, "clients", "category", "TEXT")
    _add_column_if_missing(conn, "clients", "location", "TEXT")
    _add_column_if_missing(conn, "clients", "birthdays", "TEXT")
    _add_column_if_missing(conn, "feedback", "recommended", "TEXT")
    _add_column_if_missing(conn, "feedback", "triage", "TEXT")
    _add_column_if_missing(conn, "campaigns", "campaign_type", "TEXT NOT NULL DEFAULT 'product_group'")
    _add_column_if_missing(conn, "campaigns", "product_id", "INTEGER")
    _add_column_if_missing(conn, "campaigns", "group_id", "INTEGER")
    _add_column_if_missing(conn, "campaigns", "client_id", "INTEGER")
    _add_column_if_missing(conn, "campaigns", "my_group_link", "TEXT")
    _add_column_if_missing(conn, "campaigns", "scheduled_time", "TEXT")
    _add_column_if_missing(conn, "campaigns", "status", "TEXT DEFAULT 'isScheduledFor'")
    _add_column_if_missing(conn, "campaigns", "rePost", "INTEGER DEFAULT 0")
    _add_column_if_missing(conn, "campaigns", "repeatPost", "INTEGER DEFAULT 0")
    _add_column_if_missing(conn, "campaigns", "frequency", "TEXT")
    _add_column_if_missing(conn, "campaigns", "repeat_day", "INTEGER")
    _add_column_if_missing(conn, "campaigns", "repeat_time", "TEXT")
    _add_column_if_missing(conn, "campaigns", "target_scope", "TEXT DEFAULT 'single'")
    _add_column_if_missing(conn, "campaigns", "auto_product", "INTEGER DEFAULT 0")
    _add_column_if_missing(conn, "campaigns", "batch_size", "INTEGER DEFAULT 0")
    _add_column_if_missing(conn, "campaigns", "duration_minutes", "INTEGER DEFAULT 60")
    _add_column_if_missing(conn, "campaigns", "last_run_at", "TEXT")
    _add_column_if_missing(conn, "campaigns", "next_run_at", "TEXT")
    _add_column_if_missing(conn, "campaigns", "posts_sent", "INTEGER DEFAULT 0")
    _add_column_if_missing(conn, "campaigns", "capture_replies", "INTEGER DEFAULT 0")
    _add_column_if_missing(conn, "campaigns", "capture_dwell_seconds", "INTEGER DEFAULT 30")
    _add_column_if_missing(conn, "campaign_posts", "product_id", "INTEGER")
    # ── Multi-workspace / multi-account scope columns ────────────────────
    _add_column_if_missing(conn, "products", "platform", "TEXT DEFAULT 'whatsapp'")
    for _table in (
        "products", "groups", "platform_targets", "clients", "campaigns",
        "campaign_posts", "group_batches", "targets", "target_collections",
        "client_batches", "schedules", "analytics", "campaign_runs",
        "campaign_run_targets", "campaign_run_events", "group_messages",
        "group_link_vault", "market_reports", "logs",
    ):
        _add_column_if_missing(conn, _table, "workspace_id", "INTEGER")
        _add_column_if_missing(conn, _table, "account_id", "INTEGER")
    _add_column_if_missing(conn, "accounts", "session_dir", "TEXT")
    _add_column_if_missing(conn, "accounts", "is_demo", "INTEGER DEFAULT 1")
    _add_column_if_missing(conn, "accounts", "credentials_ref", "TEXT")
    _add_column_if_missing(conn, "accounts", "updated_at", "TEXT")
    _add_column_if_missing(conn, "workspaces", "updated_at", "TEXT")

    # First-run defaults: one workspace and one WhatsApp account that keeps
    # using the historical whatsapp_session profile.
    default_ws = conn.execute("SELECT id FROM workspaces ORDER BY id LIMIT 1").fetchone()
    if not default_ws:
        cur = conn.execute("INSERT INTO workspaces (name, slug) VALUES ('Default workspace', 'default')")
        default_ws_id = int(cur.lastrowid)
    else:
        default_ws_id = int(default_ws["id"])
    default_acct = conn.execute("SELECT id FROM accounts ORDER BY id LIMIT 1").fetchone()
    if not default_acct:
        cur = conn.execute(
            "INSERT INTO accounts (workspace_id, platform, label, auth_mode, session_dir, is_demo) "
            "VALUES (?, 'whatsapp', 'Primary WhatsApp', 'qr', ?, 0)",
            (default_ws_id, str(SESSION_DIR)),
        )
        default_acct_id = int(cur.lastrowid)
    else:
        default_acct_id = int(default_acct["id"])

    # Backfill every owned row into the default scope. NULL scope is also
    # treated as the default at read time, so half-migrated data stays visible.
    _legacy_scoped = (
        "products", "groups", "platform_targets", "clients", "campaigns",
        "campaign_posts", "group_batches", "client_batches", "schedules",
        "analytics", "campaign_runs", "campaign_run_targets",
        "campaign_run_events", "group_messages", "group_link_vault",
        "market_reports", "logs",
    )
    _backfill_scope(conn, _legacy_scoped, default_ws_id, default_acct_id)
    # Copy the legacy destination tables into the single canonical store. If
    # this database has already been migrated, this only makes sure the
    # compatibility views exist.
    _migrate_legacy_targets(conn, default_ws_id, default_acct_id)
    _backfill_scope(
        conn,
        ("targets", "target_collections"),
        default_ws_id,
        default_acct_id,
    )
    # Preserve any legacy single-row connection state under the default
    # account, then make sure every account has a state row.
    conn.execute(
        "INSERT OR IGNORE INTO account_connection_state "
        "(account_id, state, message, attempt, max_attempts, qr_visible, next_retry_at, updated_at) "
        "SELECT ?, state, message, attempt, max_attempts, qr_visible, next_retry_at, updated_at "
        "FROM bot_state WHERE id = 1",
        (default_acct_id,),
    )
    conn.execute(
        "INSERT OR IGNORE INTO account_connection_state (account_id, state) "
        "SELECT id, 'unknown' FROM accounts"
    )
    conn.execute("CREATE INDEX IF NOT EXISTS idx_products_scope ON products(account_id, workspace_id)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_targets_scope ON targets(account_id, workspace_id)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_targets_platform_kind ON targets(platform, kind)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_target_collections_scope ON target_collections(account_id, workspace_id)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_collection_members_target ON target_collection_members(target_id)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_campaign_targets_target ON campaign_targets(target_id)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_campaign_collections_collection ON campaign_target_collections(collection_id)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_clients_scope ON clients(account_id, workspace_id)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_campaigns_scope ON campaigns(account_id, workspace_id)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_runs_scope ON campaign_runs(account_id, workspace_id)")
    # Normalise legacy datetime-local values ("2026-12-01T09:00") so schedule
    # comparisons against "%Y-%m-%d %H:%M" work consistently.
    conn.execute("UPDATE schedules SET start_time = REPLACE(start_time, 'T', ' '), end_time = REPLACE(end_time, 'T', ' ')")
    conn.execute("UPDATE campaigns SET scheduled_time = REPLACE(scheduled_time, 'T', ' ') WHERE scheduled_time IS NOT NULL")
    # Normalise legacy birthday formats (DD/MM/YYYY or DD-MM-YYYY) to ISO so the
    # UI date picker and the API validators agree on the stored representation.
    birthday_rows = conn.execute(
        "SELECT id, birthdays FROM clients WHERE birthdays IS NOT NULL AND birthdays != ''"
    ).fetchall()
    _legacy_date = re.compile(r"^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$")
    for row in birthday_rows:
        match = _legacy_date.match(row["birthdays"].strip())
        if not match:
            continue
        day, month, year = (int(group) for group in match.groups())
        try:
            conn.execute(
                "UPDATE clients SET birthdays = ? WHERE id = ?",
                (date(year, month, day).isoformat(), row["id"]),
            )
        except ValueError:
            pass
    # A crash/reload mid-run would otherwise leave a campaign stuck as
    # "isRunning" forever, blocking every future campaign as "busy".
    stale = conn.execute("SELECT COUNT(*) AS c FROM campaigns WHERE status = 'isRunning'").fetchone()["c"]
    if stale:
        conn.execute("UPDATE campaigns SET status = 'isPosted' WHERE status = 'isRunning'")
    # Same idea for live run state: a process that died mid-run must not leave
    # a forever-"running" run behind.
    conn.execute(
        "UPDATE campaign_runs SET status = 'interrupted', phase = 'finished', "
        "finished_at = COALESCE(finished_at, datetime('now')) "
        "WHERE status IN ('starting', 'running', 'paused', 'waiting_login', "
        "'waiting_qr', 'reconnecting')"
    )
    conn.execute("INSERT OR IGNORE INTO bot_state (id, state) VALUES (1, 'unknown')")
    conn.commit()
    conn.close()

def log(level: str, message: str, source: str = "bot") -> None:
    conn = get_conn()
    account_id = workspace_id = None
    try:
        import scope as _scope

        active = _scope.current_scope()
        account_id = active.account_id
        workspace_id = active.workspace_id
    except Exception:
        # Logging must never fail because scope resolution is unavailable.
        pass
    conn.execute(
        "INSERT INTO logs (level, message, source, account_id, workspace_id) VALUES (?, ?, ?, ?, ?)",
        (level, message, source, account_id, workspace_id),
    )
    conn.commit()
    conn.close()

def logs(limit: int = 50) -> List[dict]:
    conn = get_conn()
    try:
        import scope as _scope

        aid = _scope.current_scope().account_id
    except Exception:
        aid = 1
    rows = conn.execute(
        "SELECT * FROM logs WHERE COALESCE(account_id, 1) = ? ORDER BY id DESC LIMIT ?",
        (aid, limit),
    ).fetchall()
    conn.close()
    return [dict(r) for r in rows]

def query(sql: str, params: tuple = ()) -> List[dict]:
    conn = get_conn()
    rows = conn.execute(sql, params).fetchall()
    conn.close()
    return [dict(r) for r in rows]

def execute(sql: str, params: tuple = ()) -> int:
    conn = get_conn()
    cur = conn.execute(sql, params)
    conn.commit()
    lastrowid = cur.lastrowid
    conn.close()
    return lastrowid
