"""Per-account connection state plus live-run event mirroring.

``login_manager`` calls :func:`update_connection_state` at each meaningful
transition. State is keyed by account, so two WhatsApp identities (or a
WhatsApp + Instagram demo account) never overwrite each other. When a run is
active, transitions are mirrored into ``campaign_run_events`` (and therefore
the Live page) for the same account only.
"""

from __future__ import annotations

from typing import Any, Dict, Optional

from db_logic import get_conn

from . import settings as app_settings

PAUSED_BY_CONNECTION = ("launching", "loading", "disconnected", "waiting_login", "waiting_qr", "reconnecting")
EVER_CONNECTED_KEY = "whatsapp_ever_connected"


def _active_account_id(account_id: Optional[int] = None) -> int:
    if account_id is not None:
        return int(account_id)
    try:
        import scope

        return scope.current_scope().account_id
    except Exception:
        return 1


def get_connection_state(account_id: Optional[int] = None) -> Dict[str, Any]:
    aid = _active_account_id(account_id)
    conn = get_conn()
    try:
        row = conn.execute(
            "SELECT * FROM account_connection_state WHERE account_id = ?", (aid,)
        ).fetchone()
    finally:
        conn.close()
    if not row:
        return {
            "account_id": aid,
            "state": "unknown",
            "message": None,
            "attempt": 0,
            "max_attempts": None,
            "qr_visible": False,
            "next_retry_at": None,
            "updated_at": None,
        }
    data = dict(row)
    data["qr_visible"] = bool(data.get("qr_visible"))
    return data


def update_connection_state(
    state: str,
    message: Optional[str] = None,
    *,
    attempt: int = 0,
    max_attempts: Optional[int] = None,
    qr_visible: bool = False,
    next_retry_at: Optional[str] = None,
    account_id: Optional[int] = None,
) -> None:
    """Persist a connection transition for one account, skipping no-ops."""
    aid = _active_account_id(account_id)
    state = state or "unknown"
    conn = get_conn()
    previous = conn.execute(
        "SELECT * FROM account_connection_state WHERE account_id = ?", (aid,)
    ).fetchone()
    changed = True
    if previous:
        changed = (
            previous["state"] != state
            or (previous["message"] or "") != (message or "")
            or int(previous["attempt"] or 0) != int(attempt or 0)
            or bool(previous["qr_visible"]) != bool(qr_visible)
        )
    if not changed:
        conn.close()
        return

    conn.execute(
        "INSERT INTO account_connection_state "
        "(account_id, state, message, attempt, max_attempts, qr_visible, next_retry_at, updated_at) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now')) "
        "ON CONFLICT(account_id) DO UPDATE SET state = excluded.state, message = excluded.message, "
        "attempt = excluded.attempt, max_attempts = excluded.max_attempts, "
        "qr_visible = excluded.qr_visible, next_retry_at = excluded.next_retry_at, "
        "updated_at = excluded.updated_at",
        (aid, state, message, int(attempt or 0), max_attempts, 1 if qr_visible else 0, next_retry_at),
    )

    run = conn.execute(
        "SELECT id, campaign_id, status FROM campaign_runs "
        "WHERE COALESCE(account_id, 1) = ? "
        "AND status IN ('starting', 'running', 'paused', 'waiting_login', 'waiting_qr', 'reconnecting') "
        "ORDER BY id DESC LIMIT 1",
        (aid,),
    ).fetchone()
    if run:
        run_id = int(run["id"])
        conn.execute(
            "INSERT INTO campaign_run_events "
            "(run_id, campaign_id, account_id, level, event_type, message) "
            "VALUES (?, ?, ?, ?, 'connection_state', ?)",
            (
                run_id,
                int(run["campaign_id"]),
                aid,
                "error" if state == "error" else ("warning" if state in PAUSED_BY_CONNECTION else "info"),
                f"Connection: {state}" + (f" ({message})" if message else ""),
            ),
        )
        if state == "connected":
            if run["status"] in ("waiting_login", "waiting_qr", "reconnecting", "paused"):
                conn.execute(
                    "UPDATE campaign_runs SET status = 'running', last_update = datetime('now') "
                    "WHERE id = ?",
                    (run_id,),
                )
        elif state in ("waiting_login", "waiting_qr"):
            conn.execute(
                "UPDATE campaign_runs SET status = ?, last_update = datetime('now') WHERE id = ?",
                (state, run_id),
            )
        elif state in ("launching", "loading", "disconnected", "reconnecting"):
            conn.execute(
                "UPDATE campaign_runs SET status = 'reconnecting', last_update = datetime('now') "
                "WHERE id = ?",
                (run_id,),
            )
    conn.commit()
    conn.close()
    if state == "connected":
        try:
            import scope as _scope

            app_settings.set_meta_int(_scope.account_meta_key(EVER_CONNECTED_KEY, aid), 1)
        except Exception:
            # Pairing status is a UI hint; never break state updates over it.
            pass
