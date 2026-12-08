"""Workspace / account scoping for the dashboard and the campaign runner.

Every owned row carries ``workspace_id`` and ``account_id``. A request resolves
its scope from the ``X-Workspace-Id`` / ``X-Account-Id`` headers (or the
``workspace_id`` / ``account_id`` query parameters), falling back to the first
account in the database. Background work sets the scope explicitly before it
touches the database.

Legacy rows created before multi-account support have ``NULL`` scope columns and
belong to the default account (id 1). ``account_clause`` maps those NULLs to the
default so existing single-account databases and tests keep working unchanged.
"""

from __future__ import annotations

from contextvars import ContextVar, Token
from dataclasses import dataclass
from typing import Any, Dict, Optional, Tuple

DEFAULT_WORKSPACE_ID = 1
DEFAULT_ACCOUNT_ID = 1
PLATFORMS = ("whatsapp", "instagram", "facebook", "linkedin", "x")


class ScopeNotFound(LookupError):
    """A requested workspace/account does not exist (or does not belong to it)."""


@dataclass(frozen=True)
class Scope:
    workspace_id: int
    account_id: int
    workspace_name: str
    account_label: str
    platform: str
    auth_mode: str
    session_dir: Optional[str] = None
    is_demo: bool = True

    def as_dict(self) -> Dict[str, Any]:
        return {
            "workspace_id": self.workspace_id,
            "account_id": self.account_id,
            "workspace_name": self.workspace_name,
            "account_label": self.account_label,
            "platform": self.platform,
            "auth_mode": self.auth_mode,
            "session_dir": self.session_dir,
            "is_demo": self.is_demo,
        }


_scope_var: ContextVar[Optional[Scope]] = ContextVar("marketing_scope", default=None)


def _connect():
    # Imported lazily so db_logic can import scope helpers without a cycle.
    from db_logic import get_conn

    return get_conn()


def _default_session_dir() -> str:
    from config import SESSION_DIR

    return str(SESSION_DIR)


def _row_to_scope(row: Any) -> Scope:
    return Scope(
        workspace_id=int(row["workspace_id"]),
        account_id=int(row["account_id"]),
        workspace_name=row["workspace_name"] or "Workspace",
        account_label=row["account_label"] or "Account",
        platform=row["platform"] or "whatsapp",
        auth_mode=row["auth_mode"] or "mock",
        session_dir=row["session_dir"],
        is_demo=bool(row["is_demo"]) if row["is_demo"] is not None else True,
    )


_ACCOUNT_SCOPE_SQL = (
    "SELECT a.id AS account_id, a.workspace_id, a.platform, a.label AS account_label, "
    "       a.auth_mode, a.session_dir, a.is_demo, w.name AS workspace_name "
    "FROM accounts a JOIN workspaces w ON w.id = a.workspace_id "
)


def default_scope() -> Scope:
    conn = _connect()
    try:
        row = conn.execute(_ACCOUNT_SCOPE_SQL + "ORDER BY a.id LIMIT 1").fetchone()
    finally:
        conn.close()
    if row:
        return _row_to_scope(row)
    # Before init_db() has run (or on a brand-new empty DB) keep the old
    # single-account behaviour instead of crashing every request.
    from config import SESSION_DIR

    return Scope(
        workspace_id=DEFAULT_WORKSPACE_ID,
        account_id=DEFAULT_ACCOUNT_ID,
        workspace_name="Default workspace",
        account_label="Primary WhatsApp",
        platform="whatsapp",
        auth_mode="qr",
        session_dir=str(SESSION_DIR),
        is_demo=False,
    )


def resolve_scope(
    workspace_id: Optional[int] = None,
    account_id: Optional[int] = None,
) -> Scope:
    """Resolve and validate a scope, raising ``ScopeNotFound`` on mismatch."""
    if account_id is not None:
        conn = _connect()
        try:
            row = conn.execute(
                _ACCOUNT_SCOPE_SQL + "WHERE a.id = ?", (int(account_id),)
            ).fetchone()
        finally:
            conn.close()
        if not row:
            raise ScopeNotFound(f"account {account_id} not found")
        scope = _row_to_scope(row)
        if workspace_id is not None and scope.workspace_id != int(workspace_id):
            raise ScopeNotFound("account does not belong to the requested workspace")
        return scope

    if workspace_id is not None:
        conn = _connect()
        try:
            row = conn.execute(
                _ACCOUNT_SCOPE_SQL + "WHERE a.workspace_id = ? ORDER BY a.id LIMIT 1",
                (int(workspace_id),),
            ).fetchone()
            exists = conn.execute(
                "SELECT id FROM workspaces WHERE id = ?", (int(workspace_id),)
            ).fetchone()
        finally:
            conn.close()
        if not exists:
            raise ScopeNotFound(f"workspace {workspace_id} not found")
        if not row:
            raise ScopeNotFound(f"workspace {workspace_id} has no accounts")
        return _row_to_scope(row)

    return default_scope()


def current_scope() -> Scope:
    return _scope_var.get() or default_scope()


def set_scope(scope: Scope) -> Token:
    return _scope_var.set(scope)


def reset_scope(token: Token) -> None:
    _scope_var.reset(token)


def use_scope(scope: Scope):
    """Context manager that restores the previous scope on exit."""
    from contextlib import contextmanager

    @contextmanager
    def _ctx():
        token = set_scope(scope)
        try:
            yield scope
        finally:
            reset_scope(token)

    return _ctx()


def account_clause(alias: str = "") -> Tuple[str, Tuple[int]]:
    """SQL predicate that keeps legacy NULL account ids in the default scope."""
    prefix = f"{alias}." if alias else ""
    return f"COALESCE({prefix}account_id, {DEFAULT_ACCOUNT_ID}) = ?", (current_scope().account_id,)


def workspace_clause(alias: str = "") -> Tuple[str, Tuple[int]]:
    prefix = f"{alias}." if alias else ""
    return (
        f"COALESCE({prefix}workspace_id, {DEFAULT_WORKSPACE_ID}) = ?",
        (current_scope().workspace_id,),
    )


def scoped_row(table: str, row_id: int, alias: str = "") -> Optional[Dict[str, Any]]:
    """Return a row only when it belongs to the active account, else ``None``."""
    from db_logic import query

    clause, params = account_clause(alias)
    rows = query(f"SELECT * FROM {table} {alias + ' ' if alias else ''}WHERE id = ? AND {clause}", (row_id,) + params)
    return rows[0] if rows else None


def require_scoped_row(table: str, row_id: int, alias: str = "") -> Dict[str, Any]:
    row = scoped_row(table, row_id, alias=alias)
    if not row:
        # Cross-scope requests deliberately look like missing rows.
        raise LookupError(f"{table} row {row_id} not found")
    return row


def account_meta_key(base: str, account_id: Optional[int] = None) -> str:
    """Namespace runtime meta but keep the default account on legacy keys."""
    aid = int(account_id or current_scope().account_id)
    return base if aid == DEFAULT_ACCOUNT_ID else f"account:{aid}:{base}"


def all_accounts() -> list:
    """Every account, for startup jobs that must touch all scopes."""
    from db_logic import query

    return query(_ACCOUNT_SCOPE_SQL + "ORDER BY a.id")


def scope_for_account(account_id: int) -> Scope:
    return resolve_scope(account_id=account_id)
