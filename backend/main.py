from fastapi import FastAPI, HTTPException, BackgroundTasks, UploadFile, File, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, PlainTextResponse, Response, JSONResponse
from contextlib import asynccontextmanager
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional
import threading
import os
import sys
import socket
import time
import webbrowser
import shutil
import json
import ssl
import uuid
import urllib.error
import urllib.request
from pathlib import Path
import uvicorn

import certifi

from app_version import APP_VERSION
from db_logic import init_db, log, logs, get_conn, query, execute
from bot import reports
from config import DB_PATH, API_HOST, API_PORT, UPLOAD_DIR, SESSION_DIR
import scope as app_scope
from platforms import platform_catalog, get_capabilities
from bot import (
    WhatsAppBot, stop_bot, stop_all_bots, run_campaign, cancel_campaign, try_claim_campaign,
    is_any_campaign_running, get_busy_recommendation, concurrent_run_warning,
    check_schedule_conflicts, run_due_schedules, due_campaigns,
    sync_all_campaigns, defer_campaign,
    reset_products_if_all_posted,
    session_qr, show_browser, use_headless, use_headed,
)
from bot import run_state
from bot import settings as app_settings
from bot import maintenance
from bot.live_state import get_connection_state
from bot.campaign_runner import (
    get_max_group_misses,
    preview_remaining,
    set_max_group_misses,
    session_status,
    reset_session,
)
from scheduling import (
    sync_campaign_schedule, set_campaign_pending_product, refresh_pending_products,
    parse_dt, fmt_dt,
)
from seed_groups import maybe_seed_groups, seed_groups, SEED_JSON
from seed_products import seed_products
from models import (
    Product, ProductInput, ProductStatusUpdate, Group, GroupInput, Client, ClientInput,
    Target, TargetInput, TargetCollection, TargetCollectionBase,
    Feedback, FeedbackInput, FeedbackUpdate,
    Campaign, CampaignInput, GroupBatch, GroupBatchBase, ClientBatch, ClientBatchBase,
    Schedule, ScheduleBase, LogEntry,
    LiveDbPayload, LiveDbHealth, LiveDbFlow, LiveDbStepFailure, LiveDbEvent, LiveDbRun,
    Workspace, WorkspaceBase, Account, AccountBase, AccountUpdate,
    PlatformTarget, PlatformTargetBase, CloneRequest,
)

@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    log("info", "api started", "api")
    base_dir = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))
    playwright_dir = os.path.join(base_dir, "ms-playwright")
    if os.path.isdir(playwright_dir):
        os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", playwright_dir)
    sync_all_campaigns()
    maybe_seed_groups()
    try:
        # Short-lived hosts and first-run installs still benefit: this only
        # deletes operational history older than the retention window.
        maintenance.maybe_retention_cleanup(
            app_settings.get_int("retention_days", 30),
            min_interval_hours=app_settings.get_int("retention_interval_hours", 24),
        )
    except Exception as exc:
        log("error", f"startup retention cleanup failed: {exc}", "maintenance")
    start_scheduler()
    yield
    _scheduler_stop.set()
    stop_all_bots()


app = FastAPI(title="Marketing Bot API", version=APP_VERSION, lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Uploaded media is always served, whether or not the UI is built yet.
app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")

_scheduler_thread: Optional[threading.Thread] = None
_scheduler_stop = threading.Event()


@app.middleware("http")
async def scope_middleware(request: Request, call_next):
    """Resolve the workspace/account for every request.

    The dashboard persists its active scope in localStorage and sends it as
    headers. Missing headers keep the historical single-account behaviour
    (default account), which also keeps existing tests and bookmarks working.
    """
    def _int(value):
        try:
            return int(value) if value not in (None, "", "undefined", "null") else None
        except (TypeError, ValueError):
            return None

    workspace_id = _int(request.headers.get("X-Workspace-Id")) or _int(
        request.query_params.get("workspace_id")
    )
    account_id = _int(request.headers.get("X-Account-Id")) or _int(
        request.query_params.get("account_id")
    )
    try:
        active = app_scope.resolve_scope(workspace_id=workspace_id, account_id=account_id)
    except app_scope.ScopeNotFound as exc:
        return JSONResponse(status_code=404, content={"detail": str(exc)})
    token = app_scope.set_scope(active)
    try:
        response = await call_next(request)
    finally:
        app_scope.reset_scope(token)
    response.headers["X-Workspace-Id"] = str(active.workspace_id)
    response.headers["X-Account-Id"] = str(active.account_id)
    response.headers["X-Account-Platform"] = active.platform
    return response


def _current_account_id() -> int:
    return app_scope.current_scope().account_id


def _current_workspace_id() -> int:
    return app_scope.current_scope().workspace_id


def _scoped_or_404(table: str, row_id: int) -> dict:
    row = app_scope.scoped_row(table, row_id)
    if not row:
        raise HTTPException(status_code=404, detail=f"{table.rstrip('s')} not found")
    return row


def _frontend_dist() -> Path:
    """Locate frontend/dist in a source checkout and in a packaged build."""
    candidates: List[Path] = []
    meipass = getattr(sys, "_MEIPASS", None)
    if meipass:
        candidates.append(Path(meipass) / "frontend" / "dist")
    candidates.append(Path(__file__).resolve().parent.parent / "frontend" / "dist")
    for candidate in candidates:
        if candidate.is_dir():
            return candidate
    return candidates[-1]


FRONTEND_DIST = _frontend_dist()


GITHUB_REPO = (
    os.getenv("MARKETING_BOT_REPO", "").strip()
    or os.getenv("GITHUB_REPOSITORY", "").strip()
    or "AbelShikanda/mark1"
)
RELEASES_URL = f"https://github.com/{GITHUB_REPO}/releases"
UPDATE_CACHE_SECONDS = 600
_update_lock = threading.Lock()
_update_cache: Dict[str, Any] = {"key": None, "at": 0.0, "payload": None}


def _version_key(value: str) -> tuple:
    """Compare simple semantic versions (v1.2.3 / 1.2.3+build)."""
    text = str(value or "").strip().lower().lstrip("v")
    text = text.split("+", 1)[0].split("-", 1)[0]
    parts = []
    for chunk in text.split("."):
        digits = ""
        for char in chunk:
            if char.isdigit():
                digits += char
            else:
                break
        parts.append(int(digits or 0))
    while len(parts) < 3:
        parts.append(0)
    return tuple(parts[:3])


def _update_payload(
    *,
    status: str,
    latest_version: Optional[str] = None,
    release_name: Optional[str] = None,
    release_url: Optional[str] = None,
    published_at: Optional[str] = None,
    notes: Optional[str] = None,
    message: Optional[str] = None,
) -> dict:
    latest = str(latest_version).strip() if latest_version else None
    available = bool(latest) and _version_key(latest) > _version_key(APP_VERSION)
    return {
        "current_version": APP_VERSION,
        "latest_version": latest,
        "update_available": available,
        "release_name": release_name,
        "release_url": release_url or RELEASES_URL,
        "published_at": published_at,
        "notes": (notes or "")[:12000] or None,
        "status": status,
        "message": message,
        "repo": GITHUB_REPO,
        "checked_at": datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"),
    }


def _fetch_latest_release() -> dict:
    request = urllib.request.Request(
        f"https://api.github.com/repos/{GITHUB_REPO}/releases/latest",
        headers={
            "Accept": "application/vnd.github+json",
            "User-Agent": "MarketingBot-UpdateCheck",
        },
    )
    token = os.getenv("MARKETING_BOT_GITHUB_TOKEN", "").strip() or os.getenv("GITHUB_TOKEN", "").strip()
    if token:
        request.add_header("Authorization", f"Bearer {token}")
    # Windows Python/OpenSSL does not read the Windows certificate store here;
    # certifi's CA bundle keeps GitHub API calls working on client machines.
    context = ssl.create_default_context(cafile=certifi.where())
    with urllib.request.urlopen(request, timeout=5, context=context) as response:
        data = json.loads(response.read().decode("utf-8"))
    if not isinstance(data, dict):
        raise ValueError("GitHub returned an unexpected response")
    tag = str(data.get("tag_name") or "").strip()
    if not tag:
        raise ValueError("The latest release has no tag")
    return _update_payload(
        status="ok",
        latest_version=tag,
        release_name=data.get("name") or tag,
        release_url=data.get("html_url") or RELEASES_URL,
        published_at=data.get("published_at"),
        notes=data.get("body"),
    )


@app.get("/version")
def version():
    return {"version": APP_VERSION, "status": "ok", "repo": GITHUB_REPO}


@app.get("/updates/check")
def check_for_updates(force: bool = False):
    """Check GitHub Releases without ever installing an update.

    The dashboard uses this for its update bell and Settings card. Results are
    cached for ten minutes so normal polling cannot exhaust the GitHub API.
    """
    cache_key = f"{GITHUB_REPO}:{APP_VERSION}"
    now = time.time()
    if not force:
        with _update_lock:
            cached = _update_cache.get("payload")
            if (
                cached
                and _update_cache.get("key") == cache_key
                and now - float(_update_cache.get("at") or 0) < UPDATE_CACHE_SECONDS
            ):
                return cached

    try:
        payload = _fetch_latest_release()
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            payload = _update_payload(
                status="no_releases",
                message="No GitHub releases have been published yet.",
            )
        else:
            payload = _update_payload(
                status="unavailable",
                message=f"GitHub returned HTTP {exc.code}; try again later.",
            )
    except (urllib.error.URLError, TimeoutError, OSError, ValueError, json.JSONDecodeError) as exc:
        payload = _update_payload(
            status="unavailable",
            message=f"Could not reach GitHub Releases ({exc}).",
        )

    if payload.get("status") != "unavailable":
        with _update_lock:
            _update_cache.update({"key": cache_key, "at": now, "payload": payload})
    return payload


def start_scheduler():
    global _scheduler_thread
    if os.getenv("DISABLE_SCHEDULER", "").lower() in ("1", "true", "yes"):
        return
    if _scheduler_thread is not None and _scheduler_thread.is_alive():
        return
    _scheduler_stop.clear()

    def loop():
        while not _scheduler_stop.is_set():
            try:
                run_due_schedules()
            except Exception as e:
                log("error", f"scheduler tick error: {e}", "scheduler")
            try:
                maintenance.maybe_retention_cleanup(
                    app_settings.get_int("retention_days", 30),
                    min_interval_hours=app_settings.get_int("retention_interval_hours", 24),
                )
            except Exception as e:
                log("error", f"retention cleanup error: {e}", "maintenance")
            try:
                for _account in app_scope.all_accounts():
                    with app_scope.use_scope(
                        app_scope.resolve_scope(account_id=int(_account["account_id"]))
                    ):
                        reports.maybe_generate_weekly()
            except Exception as e:
                log("error", f"weekly market report failed: {e}", "reports")
            _scheduler_stop.wait(max(1, app_settings.get_int("scheduler_tick_seconds", 5)))

    _scheduler_thread = threading.Thread(target=loop, daemon=True)
    _scheduler_thread.start()


@app.get("/health")
def health():
    return {"status": "ok", "db": str(DB_PATH)}


# ── workspaces / accounts / platform catalogue ──────────────────────────
def _account_payload(row: dict) -> dict:
    data = dict(row)
    platform = str(data.get("platform") or "whatsapp")
    caps = get_capabilities(platform)
    data["platform_label"] = caps.label
    data["platform_badge"] = caps.badge
    data["capabilities"] = caps.as_dict()
    data["is_demo"] = bool(data.get("is_demo"))
    # Real per-account connection state (never inferred from is_demo/auth_mode).
    conn_rows = []
    if data.get("id") is not None:
        conn_rows = query(
            "SELECT state, message, updated_at FROM account_connection_state WHERE account_id = ?",
            (data.get("id"),),
        )
    if conn_rows:
        data["connection_state"] = conn_rows[0].get("state") or "unknown"
        data["connection_message"] = conn_rows[0].get("message")
        data["connection_updated_at"] = conn_rows[0].get("updated_at")
    else:
        data["connection_state"] = "unknown"
        data["connection_message"] = None
        data["connection_updated_at"] = None
    return data


def _workspace_payload(row: dict) -> dict:
    data = dict(row)
    data["account_count"] = int(data.get("account_count") or 0)
    return data


@app.get("/platforms")
def list_platforms():
    return {"platforms": platform_catalog()}


@app.get("/scope")
def get_current_scope():
    active = app_scope.current_scope()
    return {
        **active.as_dict(),
        "accounts": [_account_payload(r) for r in query(
            "SELECT * FROM accounts WHERE workspace_id = ? ORDER BY id",
            (active.workspace_id,),
        )],
        "workspaces": [_workspace_payload(r) for r in query(
            "SELECT w.*, (SELECT COUNT(*) FROM accounts a WHERE a.workspace_id = w.id) AS account_count "
            "FROM workspaces w ORDER BY w.id"
        )],
    }


@app.get("/workspaces", response_model=List[Workspace])
def list_workspaces():
    return [
        _workspace_payload(r)
        for r in query(
            "SELECT w.*, (SELECT COUNT(*) FROM accounts a WHERE a.workspace_id = w.id) AS account_count "
            "FROM workspaces w ORDER BY w.id"
        )
    ]


@app.post("/workspaces", response_model=Workspace)
def create_workspace(payload: WorkspaceBase):
    existing = query("SELECT id FROM workspaces WHERE lower(trim(name)) = lower(trim(?))", (payload.name,))
    if existing:
        raise HTTPException(status_code=400, detail="a workspace with that name already exists")
    slug = (payload.slug or payload.name).strip().lower()
    slug = "".join(ch if ch.isalnum() else "-" for ch in slug).strip("-") or None
    wid = execute(
        "INSERT INTO workspaces (name, slug, created_at) VALUES (?, ?, datetime('now'))",
        (payload.name, slug),
    )
    row = query(
        "SELECT w.*, 0 AS account_count FROM workspaces w WHERE w.id = ?", (wid,)
    )
    return _workspace_payload(row[0]) if row else {"id": wid, "name": payload.name, "account_count": 0}


@app.patch("/workspaces/{wid}", response_model=Workspace)
def update_workspace(wid: int, payload: WorkspaceBase):
    row = query("SELECT id FROM workspaces WHERE id = ?", (wid,))
    if not row:
        raise HTTPException(status_code=404, detail="workspace not found")
    execute(
        "UPDATE workspaces SET name = ?, updated_at = datetime('now') WHERE id = ?",
        (payload.name, wid),
    )
    rows = query(
        "SELECT w.*, (SELECT COUNT(*) FROM accounts a WHERE a.workspace_id = w.id) AS account_count "
        "FROM workspaces w WHERE w.id = ?",
        (wid,),
    )
    return _workspace_payload(rows[0])


@app.delete("/workspaces/{wid}")
def delete_workspace(wid: int):
    count = query("SELECT COUNT(*) AS c FROM accounts WHERE workspace_id = ?", (wid,))
    if count and int(count[0]["c"]) > 0:
        raise HTTPException(status_code=409, detail="move or delete this workspace's accounts first")
    execute("DELETE FROM workspace_templates WHERE workspace_id = ?", (wid,))
    execute("DELETE FROM workspaces WHERE id = ?", (wid,))
    return {"deleted": wid}


@app.get("/accounts", response_model=List[Account])
def list_accounts(workspace_id: Optional[int] = None):
    wid = workspace_id or _current_workspace_id()
    return [
        _account_payload(r)
        for r in query("SELECT * FROM accounts WHERE workspace_id = ? ORDER BY id", (wid,))
    ]


@app.post("/workspaces/{wid}/accounts", response_model=Account)
def create_account(wid: int, payload: AccountBase):
    workspace = query("SELECT id FROM workspaces WHERE id = ?", (wid,))
    if not workspace:
        raise HTTPException(status_code=404, detail="workspace not found")
    is_demo = bool(payload.is_demo)
    if payload.auth_mode in ("qr", "oauth") and payload.credentials_ref:
        is_demo = False
    aid = execute(
        "INSERT INTO accounts (workspace_id, platform, label, auth_mode, credentials_ref, "
        "session_dir, is_demo, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))",
        (
            wid, payload.platform, payload.label, payload.auth_mode,
            payload.credentials_ref, None, 1 if is_demo else 0,
        ),
    )
    if payload.platform == "whatsapp":
        session_dir = SESSION_DIR.parent / f"whatsapp_session_{aid}"
        session_dir.mkdir(parents=True, exist_ok=True)
        execute("UPDATE accounts SET session_dir = ? WHERE id = ?", (str(session_dir), aid))
    execute(
        "INSERT OR IGNORE INTO account_connection_state (account_id, state) VALUES (?, 'unknown')",
        (aid,),
    )
    rows = query("SELECT * FROM accounts WHERE id = ?", (aid,))
    return _account_payload(rows[0])


@app.patch("/accounts/{aid}", response_model=Account)
def update_account(aid: int, payload: AccountUpdate):
    row = query("SELECT * FROM accounts WHERE id = ?", (aid,))
    if not row:
        raise HTTPException(status_code=404, detail="account not found")
    if row[0]["workspace_id"] != _current_workspace_id() and aid != _current_account_id():
        # Accounts are visible through their workspace; do not allow a hidden
        # cross-workspace edit even when the id is guessed.
        raise HTTPException(status_code=404, detail="account not found")
    fields: List[str] = []
    params: List[Any] = []
    if payload.label is not None:
        fields.append("label = ?")
        params.append(payload.label.strip() or row[0]["label"])
    if payload.auth_mode is not None:
        fields.append("auth_mode = ?")
        params.append(payload.auth_mode)
        if payload.auth_mode == "mock":
            fields.append("is_demo = 1")
        elif payload.is_demo is None:
            fields.append("is_demo = 0")
    if payload.credentials_ref is not None:
        fields.append("credentials_ref = ?")
        params.append(payload.credentials_ref)
    if payload.is_demo is not None:
        fields.append("is_demo = ?")
        params.append(1 if payload.is_demo else 0)
    if not fields:
        raise HTTPException(status_code=400, detail="provide at least one field to update")
    fields.append("updated_at = datetime('now')")
    params.append(aid)
    execute(f"UPDATE accounts SET {', '.join(fields)} WHERE id = ?", tuple(params))
    rows = query("SELECT * FROM accounts WHERE id = ?", (aid,))
    return _account_payload(rows[0])


@app.delete("/accounts/{aid}")
def delete_account(aid: int):
    row = query("SELECT * FROM accounts WHERE id = ?", (aid,))
    if not row:
        raise HTTPException(status_code=404, detail="account not found")
    if row[0]["workspace_id"] != _current_workspace_id():
        raise HTTPException(status_code=404, detail="account not found")
    total = query("SELECT COUNT(*) AS c FROM accounts")
    if total and int(total[0]["c"]) <= 1:
        raise HTTPException(status_code=409, detail="the last account cannot be deleted")
    execute(
        "DELETE FROM campaign_targets WHERE target_id IN "
        "(SELECT id FROM targets WHERE account_id = ?)",
        (aid,),
    )
    execute(
        "DELETE FROM target_collection_members WHERE target_id IN "
        "(SELECT id FROM targets WHERE account_id = ?)",
        (aid,),
    )
    execute(
        "DELETE FROM campaign_target_collections WHERE collection_id IN "
        "(SELECT id FROM target_collections WHERE account_id = ?)",
        (aid,),
    )
    execute("DELETE FROM target_collections WHERE account_id = ?", (aid,))
    execute("DELETE FROM targets WHERE account_id = ?", (aid,))
    execute("DELETE FROM account_connection_state WHERE account_id = ?", (aid,))
    execute("DELETE FROM accounts WHERE id = ?", (aid,))
    return {"deleted": aid}


@app.get("/accounts/{aid}/targets", response_model=List[PlatformTarget])
def list_platform_targets(aid: int):
    row = query("SELECT * FROM accounts WHERE id = ?", (aid,))
    if not row or row[0]["workspace_id"] != _current_workspace_id():
        raise HTTPException(status_code=404, detail="account not found")
    return query(
        "SELECT * FROM targets WHERE account_id = ? "
        "AND NOT (platform = 'whatsapp' AND kind = 'group') ORDER BY id",
        (aid,),
    )


@app.post("/accounts/{aid}/targets", response_model=PlatformTarget)
def create_platform_target(aid: int, payload: PlatformTargetBase):
    row = query("SELECT * FROM accounts WHERE id = ?", (aid,))
    if not row or row[0]["workspace_id"] != _current_workspace_id():
        raise HTTPException(status_code=404, detail="account not found")
    tid = execute(
        "INSERT INTO targets (workspace_id, account_id, platform, name, external_id, "
        "kind, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))",
        (
            row[0]["workspace_id"], aid, payload.platform or row[0]["platform"],
            payload.name, payload.external_id, payload.kind, 1 if payload.is_active else 0,
        ),
    )
    return query("SELECT * FROM targets WHERE id = ?", (tid,))[0]


@app.patch("/platform-targets/{tid}", response_model=PlatformTarget)
def update_platform_target(tid: int, payload: PlatformTargetBase):
    row = query(
        "SELECT t.* FROM targets t JOIN accounts a ON a.id = t.account_id "
        "WHERE t.id = ? AND a.workspace_id = ?",
        (tid, _current_workspace_id()),
    )
    if not row:
        raise HTTPException(status_code=404, detail="target not found")
    execute(
        "UPDATE targets SET name = ?, external_id = ?, kind = ?, is_active = ?, "
        "updated_at = datetime('now') WHERE id = ?",
        (
            payload.name, payload.external_id, payload.kind,
            1 if payload.is_active else 0, tid,
        ),
    )
    return query("SELECT * FROM targets WHERE id = ?", (tid,))[0]


@app.delete("/platform-targets/{tid}")
def delete_platform_target(tid: int):
    row = query(
        "SELECT t.id FROM targets t JOIN accounts a ON a.id = t.account_id "
        "WHERE t.id = ? AND a.workspace_id = ?",
        (tid, _current_workspace_id()),
    )
    if not row:
        raise HTTPException(status_code=404, detail="target not found")
    execute("DELETE FROM target_collection_members WHERE target_id = ?", (tid,))
    execute("DELETE FROM campaign_targets WHERE target_id = ?", (tid,))
    execute("DELETE FROM targets WHERE id = ?", (tid,))
    return {"deleted": tid}


def _clone_rows(source_account_id: int, target_account_id: int, payload: CloneRequest) -> dict:
    source = query("SELECT * FROM accounts WHERE id = ?", (source_account_id,))
    target = query("SELECT * FROM accounts WHERE id = ?", (target_account_id,))
    if not source or not target or source[0]["workspace_id"] != target[0]["workspace_id"]:
        raise HTTPException(status_code=404, detail="source and target accounts must share a workspace")
    if source_account_id == target_account_id:
        raise HTTPException(status_code=400, detail="choose a different source account")
    active = app_scope.resolve_scope(account_id=target_account_id)
    counts = {"products": 0, "campaigns": 0, "groups": 0, "clients": 0}
    product_map: Dict[int, int] = {}

    if payload.include_groups:
        for row in query(
            "SELECT * FROM groups WHERE COALESCE(account_id, 1) = ?", (source_account_id,)
        ):
            counts["groups"] += 1
            execute(
                "INSERT INTO targets (name, category, location, n, link, is_my_group, is_core, "
                "platform, kind, account_id, workspace_id) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, 'whatsapp', 'group', ?, ?)",
                (
                    row["name"], row["category"], row["location"], row["n"], row["link"],
                    row["is_my_group"], row["is_core"], active.account_id, active.workspace_id,
                ),
            )
    if payload.include_clients:
        for row in query(
            "SELECT * FROM clients WHERE COALESCE(account_id, 1) = ?", (source_account_id,)
        ):
            counts["clients"] += 1
            execute(
                "INSERT INTO clients (name, number, category, location, birthdays, "
                "account_id, workspace_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (
                    row["name"], row["number"], row["category"], row["location"],
                    row["birthdays"], active.account_id, active.workspace_id,
                ),
            )
    if payload.include_products:
        for row in query(
            "SELECT * FROM products WHERE COALESCE(account_id, 1) = ?", (source_account_id,)
        ):
            new_id = execute(
                "INSERT INTO products (name, description, media_url, link, category, platform, "
                "status, updated_at, account_id, workspace_id) "
                "VALUES (?, ?, ?, ?, ?, ?, 'isNotPosted', datetime('now'), ?, ?)",
                (
                    row["name"], row["description"], row["media_url"], row["link"],
                    row["category"], row.get("platform") or active.platform,
                    active.account_id, active.workspace_id,
                ),
            )
            product_map[int(row["id"])] = int(new_id)
            counts["products"] += 1
    if payload.include_campaigns:
        for row in query(
            "SELECT * FROM campaigns WHERE COALESCE(account_id, 1) = ?", (source_account_id,)
        ):
            execute(
                "INSERT INTO campaigns (name, campaign_type, product_id, group_id, client_id, "
                "my_group_link, scheduled_time, status, rePost, repeatPost, frequency, repeat_day, "
                "repeat_time, target_scope, auto_product, batch_size, duration_minutes, "
                "capture_replies, capture_dwell_seconds, account_id, workspace_id) "
                "VALUES (?, ?, ?, NULL, NULL, ?, NULL, 'isScheduledFor', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    row["name"], row["campaign_type"],
                    product_map.get(int(row["product_id"])) if row.get("product_id") else None,
                    row["my_group_link"], row["rePost"], row["repeatPost"], row["frequency"],
                    row["repeat_day"], row["repeat_time"], row["target_scope"], row["auto_product"],
                    row["batch_size"], row["duration_minutes"], row["capture_replies"],
                    row["capture_dwell_seconds"], active.account_id, active.workspace_id,
                ),
            )
            counts["campaigns"] += 1
    return {"source_account_id": source_account_id, "target_account_id": target_account_id, **counts}


@app.post("/accounts/{aid}/clone-from")
def clone_from_account(aid: int, payload: CloneRequest):
    return _clone_rows(payload.source_account_id, aid, payload)


# ── workspace templates (snapshot -> independent clone) ─────────────────
@app.get("/workspace-templates")
def list_workspace_templates():
    return query(
        "SELECT id, workspace_id, kind, name, created_at, updated_at "
        "FROM workspace_templates WHERE workspace_id = ? ORDER BY id DESC",
        (_current_workspace_id(),),
    )


@app.post("/workspace-templates")
def create_workspace_template(payload: dict):
    kind = str(payload.get("kind") or "").lower()
    name = str(payload.get("name") or "").strip()
    if kind not in ("product", "campaign") or not name:
        raise HTTPException(status_code=400, detail="kind must be product|campaign and name is required")
    source_account_id = payload.get("source_account_id")
    if not source_account_id:
        raise HTTPException(status_code=400, detail="source_account_id is required")
    source = query("SELECT * FROM accounts WHERE id = ?", (int(source_account_id),))
    if not source or source[0]["workspace_id"] != _current_workspace_id():
        raise HTTPException(status_code=404, detail="source account not found")
    if kind == "product":
        rows = query(
            "SELECT name, description, media_url, link, category, platform FROM products "
            "WHERE COALESCE(account_id, 1) = ?",
            (int(source_account_id),),
        )
    else:
        rows = query(
            "SELECT name, campaign_type, my_group_link, rePost, repeatPost, frequency, "
            "repeat_day, repeat_time, target_scope, auto_product, batch_size, duration_minutes, "
            "capture_replies, capture_dwell_seconds FROM campaigns WHERE COALESCE(account_id, 1) = ?",
            (int(source_account_id),),
        )
    tid = execute(
        "INSERT INTO workspace_templates (workspace_id, kind, name, payload_json, created_at) "
        "VALUES (?, ?, ?, ?, datetime('now'))",
        (_current_workspace_id(), kind, name, json.dumps(rows)),
    )
    return {"id": tid, "kind": kind, "name": name, "row_count": len(rows)}


@app.post("/workspace-templates/{tid}/clone")
def clone_workspace_template(tid: int, payload: dict):
    account_id = payload.get("account_id")
    if not account_id:
        raise HTTPException(status_code=400, detail="account_id is required")
    target = query("SELECT * FROM accounts WHERE id = ?", (int(account_id),))
    if not target or target[0]["workspace_id"] != _current_workspace_id():
        raise HTTPException(status_code=404, detail="account not found")
    rows = query(
        "SELECT * FROM workspace_templates WHERE id = ? AND workspace_id = ?",
        (tid, _current_workspace_id()),
    )
    if not rows:
        raise HTTPException(status_code=404, detail="template not found")
    template = rows[0]
    data = json.loads(template["payload_json"] or "[]")
    active = app_scope.resolve_scope(account_id=int(account_id))
    created = 0
    for item in data:
        if template["kind"] == "product":
            execute(
                "INSERT INTO products (name, description, media_url, link, category, platform, "
                "status, updated_at, account_id, workspace_id) "
                "VALUES (?, ?, ?, ?, ?, ?, 'isNotPosted', datetime('now'), ?, ?)",
                (
                    item.get("name"), item.get("description"), item.get("media_url"),
                    item.get("link"), item.get("category"), item.get("platform") or active.platform,
                    active.account_id, active.workspace_id,
                ),
            )
        else:
            execute(
                "INSERT INTO campaigns (name, campaign_type, product_id, group_id, client_id, "
                "my_group_link, scheduled_time, status, rePost, repeatPost, frequency, repeat_day, "
                "repeat_time, target_scope, auto_product, batch_size, duration_minutes, "
                "capture_replies, capture_dwell_seconds, account_id, workspace_id) "
                "VALUES (?, ?, NULL, NULL, NULL, ?, NULL, 'isScheduledFor', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    item.get("name"), item.get("campaign_type"), item.get("my_group_link"),
                    item.get("rePost"), item.get("repeatPost"), item.get("frequency"),
                    item.get("repeat_day"), item.get("repeat_time"), item.get("target_scope"),
                    item.get("auto_product"), item.get("batch_size"), item.get("duration_minutes"),
                    item.get("capture_replies"), item.get("capture_dwell_seconds"),
                    active.account_id, active.workspace_id,
                ),
            )
        created += 1
    return {"template_id": tid, "account_id": int(account_id), "created": created}


@app.delete("/workspace-templates/{tid}")
def delete_workspace_template(tid: int):
    row = query(
        "SELECT id FROM workspace_templates WHERE id = ? AND workspace_id = ?",
        (tid, _current_workspace_id()),
    )
    if not row:
        raise HTTPException(status_code=404, detail="template not found")
    execute("DELETE FROM workspace_templates WHERE id = ?", (tid,))
    return {"deleted": tid}


# ── logs ────────────────────────────────────────────────────────────────
@app.get("/logs", response_model=List[LogEntry])
def get_logs(limit: int = 50):
    return logs(limit)


# ── products ────────────────────────────────────────────────────────────
@app.get("/products", response_model=List[Product])
def list_products():
    return query(
        "SELECT * FROM products WHERE COALESCE(account_id, 1) = ? ORDER BY id DESC",
        (_current_account_id(),),
    )


@app.post("/products", response_model=Product)
def create_product(p: ProductInput):
    active = app_scope.current_scope()
    platform = (p.platform or active.platform or "whatsapp").lower()
    pid = execute(
        "INSERT INTO products (name, description, media_url, link, category, platform, status, "
        "updated_at, account_id, workspace_id) "
        "VALUES (?, ?, ?, ?, ?, ?, 'isNotPosted', datetime('now'), ?, ?)",
        (
            p.name, p.description, p.media_url, p.link, p.category, platform,
            active.account_id, active.workspace_id,
        ),
    )
    row = query("SELECT * FROM products WHERE id = ?", (pid,))
    return row[0] if row else {
        **p.dict(), "id": pid, "platform": platform, "status": "isNotPosted",
    }


@app.patch("/products/{pid}", response_model=Product)
def update_product(pid: int, p: ProductInput):
    _scoped_or_404("products", pid)
    active = app_scope.current_scope()
    platform = (p.platform or active.platform or "whatsapp").lower()
    execute(
        "UPDATE products SET name = ?, description = ?, media_url = ?, link = ?, category = ?, "
        "platform = ?, status = ?, updated_at = datetime('now') "
        "WHERE id = ? AND COALESCE(account_id, 1) = ?",
        (
            p.name, p.description, p.media_url, p.link, p.category, platform,
            p.status, pid, active.account_id,
        ),
    )
    row = query("SELECT * FROM products WHERE id = ?", (pid,))
    if not row:
        raise HTTPException(status_code=404, detail="product not found")
    return row[0]


@app.delete("/products/{pid}")
def delete_product(pid: int):
    _scoped_or_404("products", pid)
    execute(
        "DELETE FROM products WHERE id = ? AND COALESCE(account_id, 1) = ?",
        (pid, _current_account_id()),
    )
    return {"deleted": pid}


@app.patch("/products/{pid}/status")
def update_product_status(pid: int, payload: ProductStatusUpdate):
    _scoped_or_404("products", pid)
    conn = get_conn()
    conn.execute(
        "UPDATE products SET status = ?, "
        "posted_at = CASE WHEN ? = 'isPosted' THEN datetime('now') ELSE posted_at END "
        "WHERE id = ? AND COALESCE(account_id, 1) = ?",
        (payload.status, payload.status, pid, _current_account_id()),
    )
    conn.commit()
    conn.close()
    return {"id": pid, "status": payload.status}


@app.post("/products/reset-all")
def reset_all_products():
    reset_products_if_all_posted()
    return {"reset": True}


# ── publishing targets ──────────────────────────────────────────────────
@app.get("/targets", response_model=List[Target])
def list_targets(
    platform: Optional[str] = None,
    kind: Optional[str] = None,
    active: Optional[bool] = None,
    silenced: Optional[bool] = None,
):
    clauses = ["COALESCE(account_id, 1) = ?"]
    params: List[Any] = [_current_account_id()]
    if platform:
        clauses.append("platform = ?")
        params.append(platform.strip().lower())
    if kind:
        clauses.append("kind = ?")
        params.append(kind.strip().lower())
    if active is not None:
        clauses.append("COALESCE(is_active, 1) = ?")
        params.append(1 if active else 0)
    if silenced is not None:
        clauses.append("COALESCE(is_silenced, 0) = ?")
        params.append(1 if silenced else 0)
    return query(
        f"SELECT * FROM targets WHERE {' AND '.join(clauses)} ORDER BY id DESC",
        tuple(params),
    )


@app.get("/targets/{tid}", response_model=Target)
def get_target(tid: int):
    return _scoped_or_404("targets", tid)


@app.post("/targets", response_model=Target)
def create_target(t: TargetInput):
    active_scope = app_scope.current_scope()
    tid = execute(
        "INSERT INTO targets (platform, kind, name, external_id, category, location, n, "
        "link, is_my_group, is_core, is_active, account_id, workspace_id) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (
            (t.platform or "whatsapp").lower(),
            (t.kind or "group").lower(),
            t.name,
            (t.external_id or "").strip() or None,
            t.category,
            t.location,
            max(1, t.n),
            t.link,
            1 if t.is_my_group else 0,
            1 if t.is_core else 0,
            1 if t.is_active else 0,
            active_scope.account_id,
            active_scope.workspace_id,
        ),
    )
    row = query("SELECT * FROM targets WHERE id = ?", (tid,))
    return row[0] if row else {**t.dict(), "id": tid}


@app.patch("/targets/{tid}", response_model=Target)
def update_target(tid: int, t: TargetInput):
    _scoped_or_404("targets", tid)
    execute(
        "UPDATE targets SET platform = ?, kind = ?, name = ?, external_id = ?, "
        "category = ?, location = ?, n = ?, link = ?, is_my_group = ?, is_core = ?, "
        "is_active = ?, updated_at = datetime('now') "
        "WHERE id = ? AND COALESCE(account_id, 1) = ?",
        (
            (t.platform or "whatsapp").lower(),
            (t.kind or "group").lower(),
            t.name,
            (t.external_id or "").strip() or None,
            t.category,
            t.location,
            max(1, t.n),
            t.link,
            1 if t.is_my_group else 0,
            1 if t.is_core else 0,
            1 if t.is_active else 0,
            tid,
            _current_account_id(),
        ),
    )
    return _scoped_or_404("targets", tid)


@app.patch("/targets/{tid}/active")
def set_target_active(tid: int, payload: dict):
    _scoped_or_404("targets", tid)
    execute(
        "UPDATE targets SET is_active = ?, updated_at = datetime('now') "
        "WHERE id = ? AND COALESCE(account_id, 1) = ?",
        (1 if payload.get("is_active") else 0, tid, _current_account_id()),
    )
    return {"id": tid, "is_active": bool(payload.get("is_active"))}


@app.post("/targets/{tid}/unsilence")
def unsilence_target(tid: int):
    row = _scoped_or_404("targets", tid)
    execute(
        "UPDATE targets SET is_silenced = 0, failures = 0, silenced_at = NULL, "
        "silence_reason = NULL, updated_at = datetime('now') "
        "WHERE id = ? AND COALESCE(account_id, 1) = ?",
        (tid, _current_account_id()),
    )
    log("info", f"target '{row.get('name')}' unsilenced; it is eligible again", "api")
    return _scoped_or_404("targets", tid)


@app.delete("/targets/{tid}")
def delete_target(tid: int):
    _scoped_or_404("targets", tid)
    execute("DELETE FROM target_collection_members WHERE target_id = ?", (tid,))
    execute("DELETE FROM campaign_targets WHERE target_id = ?", (tid,))
    execute(
        "DELETE FROM targets WHERE id = ? AND COALESCE(account_id, 1) = ?",
        (tid, _current_account_id()),
    )
    return {"deleted": tid}


def _unique_target_ids(target_ids) -> List[int]:
    existing = {
        int(r["id"])
        for r in query(
            "SELECT id FROM targets WHERE COALESCE(account_id, 1) = ?",
            (_current_account_id(),),
        )
    }
    result: List[int] = []
    seen = set()
    for raw in target_ids or []:
        try:
            target_id = int(raw)
        except (TypeError, ValueError):
            continue
        if target_id in seen:
            continue
        seen.add(target_id)
        if target_id in existing:
            result.append(target_id)
    return result


def _target_collection_member_ids(collection_id: int) -> List[int]:
    return [
        int(r["target_id"])
        for r in query(
            "SELECT target_id FROM target_collection_members WHERE collection_id = ? "
            "ORDER BY target_id",
            (collection_id,),
        )
    ]


def _target_collection_row(collection_id: int) -> Optional[dict]:
    rows = query(
        "SELECT b.*, "
        "(SELECT COUNT(*) FROM target_collection_members m WHERE m.collection_id = b.id) AS target_count, "
        "(SELECT COUNT(DISTINCT c.campaign_id) FROM campaign_target_collections c "
        " WHERE c.collection_id = b.id) AS campaign_count "
        "FROM target_collections b WHERE b.id = ? AND COALESCE(b.account_id, 1) = ?",
        (collection_id, _current_account_id()),
    )
    if not rows:
        return None
    row = rows[0]
    row["target_ids"] = _target_collection_member_ids(collection_id)
    return row


def _validate_target_collection_payload(payload: TargetCollectionBase, exclude_id: Optional[int] = None) -> tuple[str, List[int]]:
    name = (payload.name or "").strip()
    if not name:
        raise HTTPException(status_code=400, detail="target collection name is required")
    rows = query(
        "SELECT id FROM target_collections WHERE lower(trim(name)) = lower(trim(?)) "
        "AND COALESCE(account_id, 1) = ?",
        (name, _current_account_id()),
    )
    if any(int(r["id"]) != int(exclude_id or 0) for r in rows):
        raise HTTPException(status_code=400, detail="a target collection with that name already exists")
    target_ids = _unique_target_ids(payload.target_ids)
    if not target_ids:
        raise HTTPException(status_code=400, detail="select at least one target")
    return name, target_ids


def _save_target_collection_members(collection_id: int, target_ids: List[int]) -> None:
    execute("DELETE FROM target_collection_members WHERE collection_id = ?", (collection_id,))
    for target_id in target_ids:
        execute(
            "INSERT OR IGNORE INTO target_collection_members (collection_id, target_id) "
            "VALUES (?, ?)",
            (collection_id, target_id),
        )


@app.get("/target-collections", response_model=List[TargetCollection])
def list_target_collections():
    rows = query(
        "SELECT b.*, "
        "(SELECT COUNT(*) FROM target_collection_members m WHERE m.collection_id = b.id) AS target_count, "
        "(SELECT COUNT(DISTINCT c.campaign_id) FROM campaign_target_collections c "
        " WHERE c.collection_id = b.id) AS campaign_count "
        "FROM target_collections b WHERE COALESCE(b.account_id, 1) = ? ORDER BY b.id DESC",
        (_current_account_id(),),
    )
    for row in rows:
        row["target_ids"] = _target_collection_member_ids(row["id"])
    return rows


@app.post("/target-collections", response_model=TargetCollection)
def create_target_collection(payload: TargetCollectionBase):
    name, target_ids = _validate_target_collection_payload(payload)
    active_scope = app_scope.current_scope()
    collection_platform = (payload.platform or active_scope.platform or "whatsapp").strip().lower()
    collection_kind = (payload.kind or ("group" if collection_platform == "whatsapp" else "page")).strip().lower()
    collection_id = execute(
        "INSERT INTO target_collections (workspace_id, account_id, platform, kind, name, "
        "description, created_at) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))",
        (
            active_scope.workspace_id,
            active_scope.account_id,
            collection_platform,
            collection_kind,
            name,
            (payload.description or "").strip() or None,
        ),
    )
    _save_target_collection_members(collection_id, target_ids)
    row = _target_collection_row(collection_id)
    if row:
        return row
    raise HTTPException(status_code=400, detail="could not create target collection")


@app.patch("/target-collections/{collection_id}", response_model=TargetCollection)
def update_target_collection(collection_id: int, payload: TargetCollectionBase):
    if not _target_collection_row(collection_id):
        raise HTTPException(status_code=404, detail="target collection not found")
    name, target_ids = _validate_target_collection_payload(payload, exclude_id=collection_id)
    execute(
        "UPDATE target_collections SET name = ?, description = ?, updated_at = datetime('now') "
        "WHERE id = ? AND COALESCE(account_id, 1) = ?",
        (name, (payload.description or "").strip() or None, collection_id, _current_account_id()),
    )
    _save_target_collection_members(collection_id, target_ids)
    row = _target_collection_row(collection_id)
    if row:
        return row
    raise HTTPException(status_code=404, detail="target collection not found")


@app.delete("/target-collections/{collection_id}")
def delete_target_collection(collection_id: int):
    if not _target_collection_row(collection_id):
        raise HTTPException(status_code=404, detail="target collection not found")
    used = query(
        "SELECT COUNT(DISTINCT campaign_id) AS c FROM campaign_target_collections "
        "WHERE collection_id = ?",
        (collection_id,),
    )
    count = int(used[0]["c"] if used else 0)
    if count:
        raise HTTPException(
            status_code=409,
            detail=f"This collection is used by {count} campaign(s); remove it from those campaigns first.",
        )
    execute("DELETE FROM target_collection_members WHERE collection_id = ?", (collection_id,))
    execute("DELETE FROM target_collections WHERE id = ?", (collection_id,))
    return {"deleted": collection_id}


# ── groups (compatibility aliases over the canonical target store) ───────
@app.get("/groups", response_model=List[Group])
def list_groups():
    return query(
        "SELECT * FROM groups WHERE COALESCE(account_id, 1) = ? ORDER BY id DESC",
        (_current_account_id(),),
    )


@app.post("/groups", response_model=Group)
def create_group(g: GroupInput):
    active = app_scope.current_scope()
    gid = execute(
        "INSERT INTO targets (name, category, location, n, link, is_my_group, is_core, "
        "platform, kind, account_id, workspace_id) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, 'whatsapp', 'group', ?, ?)",
        (g.name, g.category, g.location, max(1, g.n), g.link,
         1 if g.is_my_group else 0, 1 if g.is_core else 0,
         active.account_id, active.workspace_id),
    )
    row = query("SELECT * FROM groups WHERE id = ?", (gid,))
    return row[0] if row else {**g.dict(), "id": gid}


@app.patch("/groups/{gid}")
def update_group(gid: int, g: GroupInput):
    _scoped_or_404("groups", gid)
    execute(
        "UPDATE targets SET name = ?, category = ?, location = ?, n = ?, link = ?, "
        "is_my_group = ?, is_core = ? WHERE id = ? AND platform = 'whatsapp' "
        "AND kind = 'group' AND COALESCE(account_id, 1) = ?",
        (g.name, g.category, g.location, max(1, g.n), g.link,
         1 if g.is_my_group else 0, 1 if g.is_core else 0, gid, _current_account_id()),
    )
    return {"id": gid}


@app.patch("/groups/{gid}/active")
def set_group_active(gid: int, payload: dict):
    _scoped_or_404("groups", gid)
    execute(
        "UPDATE targets SET is_active = ? WHERE id = ? AND platform = 'whatsapp' "
        "AND kind = 'group' AND COALESCE(account_id, 1) = ?",
        (1 if payload.get("is_active") else 0, gid, _current_account_id()),
    )
    return {"id": gid, "is_active": bool(payload.get("is_active"))}


@app.post("/groups/{gid}/unsilence")
def unsilence_group(gid: int):
    row = _scoped_or_404("groups", gid)
    execute(
        "UPDATE targets SET is_silenced = 0, failures = 0, silenced_at = NULL, "
        "silence_reason = NULL WHERE id = ? AND platform = 'whatsapp' "
        "AND kind = 'group' AND COALESCE(account_id, 1) = ?",
        (gid, _current_account_id()),
    )
    log("info", f"group '{row.get('name')}' unsilenced; it is eligible again", "api")
    updated = query("SELECT * FROM groups WHERE id = ?", (gid,))
    return updated[0] if updated else {"id": gid}


@app.delete("/groups/{gid}")
def delete_group(gid: int):
    _scoped_or_404("groups", gid)
    # Keep live batch presets accurate: a deleted group cannot remain a member.
    execute("DELETE FROM target_collection_members WHERE target_id = ?", (gid,))
    execute("DELETE FROM campaign_targets WHERE target_id = ?", (gid,))
    execute(
        "DELETE FROM targets WHERE id = ? AND platform = 'whatsapp' AND kind = 'group' "
        "AND COALESCE(account_id, 1) = ?",
        (gid, _current_account_id()),
    )
    return {"deleted": gid}


# ── clients ─────────────────────────────────────────────────────────────
@app.get("/clients", response_model=List[Client])
def list_clients():
    return query(
        "SELECT * FROM clients WHERE COALESCE(account_id, 1) = ? ORDER BY id DESC",
        (_current_account_id(),),
    )


@app.post("/clients", response_model=Client)
def create_client(c: ClientInput):
    active = app_scope.current_scope()
    cid = execute(
        "INSERT INTO clients (name, number, category, location, birthdays, account_id, workspace_id) "
        "VALUES (?, ?, ?, ?, ?, ?, ?)",
        (c.name, c.number, c.category, c.location, c.birthdays, active.account_id, active.workspace_id),
    )
    row = query("SELECT * FROM clients WHERE id = ?", (cid,))
    return row[0] if row else {**c.dict(), "id": cid}


@app.patch("/clients/{cid}")
def update_client(cid: int, c: ClientInput):
    _scoped_or_404("clients", cid)
    execute(
        "UPDATE clients SET name = ?, number = ?, category = ?, location = ?, birthdays = ? "
        "WHERE id = ? AND COALESCE(account_id, 1) = ?",
        (c.name, c.number, c.category, c.location, c.birthdays, cid, _current_account_id()),
    )
    return {"id": cid}


@app.delete("/clients/{cid}")
def delete_client(cid: int):
    _scoped_or_404("clients", cid)
    execute(
        "DELETE FROM clients WHERE id = ? AND COALESCE(account_id, 1) = ?",
        (cid, _current_account_id()),
    )
    return {"deleted": cid}


# ── batches (shared core for groups and clients) ────────────────────────
_BATCH_KINDS: Dict[str, Dict[str, str]] = {
    "group": {
        "batch_table": "target_collections",
        "member_table": "target_collection_members",
        "batch_ref": "collection_id",
        "member_ref": "target_id",
        "base_table": "targets",
        "base_ref": "target_id",
        "ids_field": "group_ids",
        "label": "group",
        "batch_where": "platform = 'whatsapp' AND kind = 'group'",
        "base_where": "platform = 'whatsapp' AND kind = 'group'",
    },
    "client": {
        "batch_table": "client_batches",
        "member_table": "client_batch_members",
        "batch_ref": "batch_id",
        "member_ref": "client_id",
        "base_table": "clients",
        "base_ref": "client_id",
        "ids_field": "client_ids",
        "label": "client",
        "batch_where": "",
        "base_where": "",
    },
}


def _kind_cfg(kind: str) -> Dict[str, str]:
    cfg = _BATCH_KINDS.get(kind)
    if not cfg:
        raise HTTPException(status_code=500, detail=f"unknown batch kind '{kind}'")
    return cfg


def _batch_member_ids(kind: str, batch_id: int) -> List[int]:
    cfg = _kind_cfg(kind)
    return [
        int(r["member"])
        for r in query(
            f"SELECT {cfg['member_ref']} AS member FROM {cfg['member_table']} "
            f"WHERE {cfg['batch_ref']} = ? ORDER BY member",
            (batch_id,),
        )
    ]


def _unique_existing_batch_members(kind: str, member_ids) -> List[int]:
    cfg = _kind_cfg(kind)
    extra = f" AND {cfg['base_where']}" if cfg.get("base_where") else ""
    existing = {
        int(r["id"])
        for r in query(
            f"SELECT id FROM {cfg['base_table']} WHERE COALESCE(account_id, 1) = ?{extra}",
            (_current_account_id(),),
        )
    }
    result: List[int] = []
    seen = set()
    for raw in member_ids or []:
        try:
            member_id = int(raw)
        except (TypeError, ValueError):
            continue
        if member_id in seen:
            continue
        seen.add(member_id)
        if member_id in existing:
            result.append(member_id)
    return result


def _save_batch_members(kind: str, batch_id: int, member_ids) -> None:
    cfg = _kind_cfg(kind)
    execute(f"DELETE FROM {cfg['member_table']} WHERE {cfg['batch_ref']} = ?", (batch_id,))
    for member_id in _unique_existing_batch_members(kind, member_ids):
        execute(
            f"INSERT OR IGNORE INTO {cfg['member_table']} "
            f"({cfg['batch_ref']}, {cfg['member_ref']}) VALUES (?, ?)",
            (batch_id, member_id),
        )


def _batch_name_taken(kind: str, name: str, exclude_id: Optional[int] = None) -> bool:
    cfg = _kind_cfg(kind)
    extra = f" AND {cfg['batch_where']}" if cfg.get("batch_where") else ""
    rows = query(
        f"SELECT id FROM {cfg['batch_table']} WHERE lower(trim(name)) = lower(trim(?)) "
        f"AND COALESCE(account_id, 1) = ?{extra}",
        (name, _current_account_id()),
    )
    if exclude_id is None:
        return bool(rows)
    return any(int(r["id"]) != int(exclude_id) for r in rows)


def _get_batch(kind: str, batch_id: int) -> Optional[dict]:
    if kind == "group":
        rows = query(
            "SELECT b.*, "
            "(SELECT COUNT(*) FROM group_batch_members m WHERE m.batch_id = b.id) AS group_count, "
            "(SELECT COUNT(DISTINCT cgb.campaign_id) FROM campaign_group_batches cgb "
            " WHERE cgb.batch_id = b.id) AS campaign_count "
            "FROM group_batches b WHERE b.id = ? AND COALESCE(b.account_id, 1) = ?",
            (batch_id, _current_account_id()),
        )
        if not rows:
            return None
        row = rows[0]
        row["group_ids"] = _batch_member_ids(kind, batch_id)
        return row
    rows = query(
        "SELECT b.*, "
        "(SELECT COUNT(*) FROM client_batch_members m WHERE m.batch_id = b.id) AS client_count, "
        "0 AS use_count "
        "FROM client_batches b WHERE b.id = ? AND COALESCE(b.account_id, 1) = ?",
        (batch_id, _current_account_id()),
    )
    if not rows:
        return None
    row = rows[0]
    row["client_ids"] = _batch_member_ids(kind, batch_id)
    return row


def _validate_batch_payload_core(kind: str, base, exclude_id: Optional[int] = None) -> tuple[str, List[int]]:
    cfg = _kind_cfg(kind)
    label = cfg["label"]
    name = (getattr(base, "name", "") or "").strip()
    if not name:
        raise HTTPException(status_code=400, detail=f"{label} batch name is required")
    if _batch_name_taken(kind, name, exclude_id):
        raise HTTPException(status_code=400, detail=f"a {label} batch with that name already exists")
    member_ids = _unique_existing_batch_members(kind, getattr(base, cfg["ids_field"], None))
    if not member_ids:
        raise HTTPException(status_code=400, detail=f"select at least one {label}")
    return name, member_ids


@app.get("/group-batches", response_model=List[GroupBatch])
def list_group_batches():
    rows = query(_batch_list_sql("group"), (_current_account_id(),))
    for row in rows:
        row["group_ids"] = _batch_member_ids("group", row["id"])
    return rows


@app.get("/client-batches", response_model=List[ClientBatch])
def list_client_batches():
    rows = query(_batch_list_sql("client"), (_current_account_id(),))
    for row in rows:
        row["client_ids"] = _batch_member_ids("client", row["id"])
    return rows


def _batch_list_sql(kind: str) -> str:
    if kind == "group":
        return (
            "SELECT b.*, "
            "(SELECT COUNT(*) FROM group_batch_members m WHERE m.batch_id = b.id) AS group_count, "
            "(SELECT COUNT(DISTINCT cgb.campaign_id) FROM campaign_group_batches cgb "
            " WHERE cgb.batch_id = b.id) AS campaign_count "
            "FROM group_batches b WHERE COALESCE(b.account_id, 1) = ? ORDER BY b.id DESC"
        )
    return (
        "SELECT b.*, "
        "(SELECT COUNT(*) FROM client_batch_members m WHERE m.batch_id = b.id) AS client_count, "
        "0 AS use_count "
        "FROM client_batches b WHERE COALESCE(b.account_id, 1) = ? ORDER BY b.id DESC"
    )


@app.post("/group-batches", response_model=GroupBatch)
def create_group_batch(b: GroupBatchBase):
    name, group_ids = _validate_batch_payload_core("group", b)
    active = app_scope.current_scope()
    bid = execute(
        "INSERT INTO target_collections (name, description, platform, kind, created_at, "
        "account_id, workspace_id) VALUES (?, ?, 'whatsapp', 'group', datetime('now'), ?, ?)",
        (name, (b.description or "").strip() or None, active.account_id, active.workspace_id),
    )
    _save_batch_members("group", bid, group_ids)
    row = _get_batch("group", bid)
    if row:
        return row
    raise HTTPException(status_code=400, detail="could not create group batch")


@app.post("/client-batches", response_model=ClientBatch)
def create_client_batch(b: ClientBatchBase):
    name, client_ids = _validate_batch_payload_core("client", b)
    active = app_scope.current_scope()
    bid = execute(
        "INSERT INTO client_batches (name, description, created_at, account_id, workspace_id) "
        "VALUES (?, ?, datetime('now'), ?, ?)",
        (name, (b.description or "").strip() or None, active.account_id, active.workspace_id),
    )
    _save_batch_members("client", bid, client_ids)
    row = _get_batch("client", bid)
    if row:
        return row
    raise HTTPException(status_code=400, detail="could not create client batch")


@app.patch("/group-batches/{batch_id}", response_model=GroupBatch)
def update_group_batch(batch_id: int, b: GroupBatchBase):
    if not _get_batch("group", batch_id):
        raise HTTPException(status_code=404, detail="group batch not found")
    name, group_ids = _validate_batch_payload_core("group", b, exclude_id=batch_id)
    execute(
        "UPDATE target_collections SET name = ?, description = ?, updated_at = datetime('now') "
        "WHERE id = ? AND platform = 'whatsapp' AND kind = 'group'",
        (name, (b.description or "").strip() or None, batch_id),
    )
    _save_batch_members("group", batch_id, group_ids)
    row = _get_batch("group", batch_id)
    if row:
        return row
    raise HTTPException(status_code=404, detail="group batch not found")


@app.patch("/client-batches/{batch_id}", response_model=ClientBatch)
def update_client_batch(batch_id: int, b: ClientBatchBase):
    if not _get_batch("client", batch_id):
        raise HTTPException(status_code=404, detail="client batch not found")
    name, client_ids = _validate_batch_payload_core("client", b, exclude_id=batch_id)
    execute(
        "UPDATE client_batches SET name = ?, description = ?, updated_at = datetime('now') "
        "WHERE id = ?",
        (name, (b.description or "").strip() or None, batch_id),
    )
    _save_batch_members("client", batch_id, client_ids)
    row = _get_batch("client", batch_id)
    if row:
        return row
    raise HTTPException(status_code=404, detail="client batch not found")


@app.delete("/group-batches/{batch_id}")
def delete_group_batch(batch_id: int):
    if not _get_batch("group", batch_id):
        raise HTTPException(status_code=404, detail="group batch not found")
    used = query(
        "SELECT COUNT(DISTINCT campaign_id) AS c FROM campaign_target_collections "
        "WHERE collection_id = ?",
        (batch_id,),
    )
    count = int(used[0]["c"] if used else 0)
    if count:
        raise HTTPException(
            status_code=409,
            detail=f"This batch is used by {count} campaign(s); remove it from those campaigns first.",
        )
    execute("DELETE FROM target_collection_members WHERE collection_id = ?", (batch_id,))
    execute(
        "DELETE FROM target_collections WHERE id = ? AND platform = 'whatsapp' AND kind = 'group'",
        (batch_id,),
    )
    return {"deleted": batch_id}


@app.delete("/client-batches/{batch_id}")
def delete_client_batch(batch_id: int):
    if not _get_batch("client", batch_id):
        raise HTTPException(status_code=404, detail="client batch not found")
    # Client batches are not referenced by campaigns yet, so no referential guard is needed.
    execute("DELETE FROM client_batch_members WHERE batch_id = ?", (batch_id,))
    execute("DELETE FROM client_batches WHERE id = ?", (batch_id,))
    return {"deleted": batch_id}


# ── campaigns ───────────────────────────────────────────────────────────
def _campaign_client_ids(campaign_id: int) -> List[int]:
    return [
        r["client_id"]
        for r in query(
            "SELECT client_id FROM campaign_clients WHERE campaign_id = ? ORDER BY client_id",
            (campaign_id,),
        )
    ]


def _save_campaign_clients(campaign_id: int, client_ids) -> None:
    execute("DELETE FROM campaign_clients WHERE campaign_id = ?", (campaign_id,))
    seen = set()
    for client_id in client_ids or []:
        try:
            client_id = int(client_id)
        except (TypeError, ValueError):
            continue
        if client_id in seen:
            continue
        seen.add(client_id)
        execute(
            "INSERT OR IGNORE INTO campaign_clients (campaign_id, client_id) VALUES (?, ?)",
            (campaign_id, client_id),
        )


def _requested_client_ids(c: CampaignInput) -> List[int]:
    if c.campaign_type != "product_client":
        return []
    if c.client_ids is not None:
        return [int(x) for x in c.client_ids if x is not None]
    return [c.client_id] if c.client_id else []


def _campaign_target_ids(campaign_id: int) -> List[int]:
    return [
        int(r["target_id"])
        for r in query(
            "SELECT target_id FROM campaign_targets WHERE campaign_id = ? ORDER BY target_id",
            (campaign_id,),
        )
    ]


def _save_campaign_targets(campaign_id: int, target_ids) -> None:
    execute("DELETE FROM campaign_targets WHERE campaign_id = ?", (campaign_id,))
    seen = set()
    for raw in target_ids or []:
        try:
            target_id = int(raw)
        except (TypeError, ValueError):
            continue
        if target_id in seen:
            continue
        seen.add(target_id)
        execute(
            "INSERT OR IGNORE INTO campaign_targets (campaign_id, target_id) VALUES (?, ?)",
            (campaign_id, target_id),
        )


def _requested_target_ids(c: CampaignInput, scope: str) -> List[int]:
    if c.campaign_type != "product_group" or scope in ("all", "batch", "collection"):
        return []
    result: List[int] = []
    seen = set()
    raw_ids = c.target_ids
    if raw_ids is None and c.group_id:
        raw_ids = [c.group_id]
    for raw in raw_ids or []:
        try:
            target_id = int(raw)
        except (TypeError, ValueError):
            continue
        if target_id in seen:
            continue
        seen.add(target_id)
        result.append(target_id)
    return result


def _validate_target_ids(target_ids: List[int]) -> None:
    if not target_ids:
        raise HTTPException(status_code=400, detail="select at least one target")
    existing = {
        int(r["id"])
        for r in query(
            "SELECT id FROM targets WHERE COALESCE(account_id, 1) = ?",
            (_current_account_id(),),
        )
    }
    if any(target_id not in existing for target_id in target_ids):
        raise HTTPException(status_code=400, detail="one or more targets were not found")


def _campaign_batch_ids(campaign_id: int) -> List[int]:
    return [
        int(r["collection_id"])
        for r in query(
            "SELECT collection_id FROM campaign_target_collections "
            "WHERE campaign_id = ? ORDER BY collection_id",
            (campaign_id,),
        )
    ]


def _save_campaign_batches(campaign_id: int, batch_ids) -> None:
    execute("DELETE FROM campaign_target_collections WHERE campaign_id = ?", (campaign_id,))
    seen = set()
    for raw in batch_ids or []:
        try:
            batch_id = int(raw)
        except (TypeError, ValueError):
            continue
        if batch_id in seen:
            continue
        seen.add(batch_id)
        execute(
            "INSERT OR IGNORE INTO campaign_target_collections (campaign_id, collection_id) "
            "VALUES (?, ?)",
            (campaign_id, batch_id),
        )


def _requested_batch_ids(c: CampaignInput, scope: str) -> List[int]:
    if c.campaign_type != "product_group" or scope not in ("batch", "collection"):
        return []
    raw_ids = c.collection_ids if c.collection_ids is not None else c.batch_ids
    result: List[int] = []
    seen = set()
    for raw in raw_ids or []:
        if raw is None:
            continue
        batch_id = int(raw)
        if batch_id in seen:
            continue
        seen.add(batch_id)
        result.append(batch_id)
    return result


def _validate_batch_ids(batch_ids: List[int]) -> None:
    if not batch_ids:
        raise HTTPException(status_code=400, detail="select at least one target collection")
    existing = {
        int(r["id"])
        for r in query(
            "SELECT id FROM target_collections WHERE COALESCE(account_id, 1) = ? "
            "AND platform = 'whatsapp' AND kind = 'group'",
            (_current_account_id(),),
        )
    }
    if any(batch_id not in existing for batch_id in batch_ids):
        raise HTTPException(status_code=400, detail="one or more target collections were not found")


@app.get("/campaigns", response_model=List[Campaign])
def list_campaigns():
    rows = query(
        "SELECT * FROM campaigns WHERE COALESCE(account_id, 1) = ? ORDER BY id DESC",
        (_current_account_id(),),
    )
    for row in rows:
        row["client_ids"] = _campaign_client_ids(row["id"])
        row["batch_ids"] = _campaign_batch_ids(row["id"])
        row["target_ids"] = _campaign_target_ids(row["id"])
        row["collection_ids"] = row["batch_ids"]
    return rows


@app.post("/campaigns", response_model=Campaign)
def create_campaign(c: CampaignInput):
    if c.campaign_type not in ("product_group", "product_client", "myGroupLink"):
        raise HTTPException(status_code=400, detail="unknown campaign type")
    scheduled = _normalise_time(c.scheduled_time) if c.scheduled_time else None
    frequency = (c.frequency or "").lower() or None
    if c.repeatPost and frequency not in ("daily", "weekly", "monthly"):
        raise HTTPException(status_code=400, detail="repeat campaigns need a daily/weekly/monthly frequency")
    client_ids = _requested_client_ids(c)
    if c.campaign_type == "product_client" and c.target_scope != "all" and not client_ids:
        raise HTTPException(status_code=400, detail="select at least one client")
    # Link campaigns always move through all eligible target groups; they never
    # use a single fixed group and never pick a product.
    scope = "all" if c.campaign_type == "myGroupLink" else (c.target_scope or "single")
    target_ids = _requested_target_ids(c, scope)
    batch_ids = _requested_batch_ids(c, scope)
    if c.campaign_type == "product_group":
        if scope in ("single", "selected"):
            _validate_target_ids(target_ids)
        elif scope in ("batch", "collection"):
            _validate_batch_ids(batch_ids)
    auto_product = 0 if c.campaign_type == "myGroupLink" else (1 if c.auto_product else 0)
    group_id = target_ids[0] if len(target_ids) == 1 else None
    active = app_scope.current_scope()
    cid = execute(
        "INSERT INTO campaigns (name, campaign_type, product_id, group_id, client_id, my_group_link, "
        "scheduled_time, status, rePost, repeatPost, frequency, repeat_day, repeat_time, "
        "target_scope, auto_product, batch_size, duration_minutes, capture_replies, capture_dwell_seconds, "
        "account_id, workspace_id) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, 'isScheduledFor', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (
            c.name, c.campaign_type, c.product_id, group_id,
            client_ids[0] if len(client_ids) == 1 else None,
            c.my_group_link,
            scheduled, 1 if c.rePost else 0, 1 if c.repeatPost else 0, frequency,
            c.repeat_day, c.repeat_time, scope,
            auto_product, max(0, c.batch_size), max(5, c.duration_minutes),
            1 if c.capture_replies else 0, max(0, min(600, int(c.capture_dwell_seconds or 0))),
            active.account_id, active.workspace_id,
        ),
    )
    _save_campaign_clients(cid, client_ids)
    _save_campaign_targets(cid, target_ids)
    _save_campaign_batches(cid, batch_ids)
    # A changed target scope/batch size starts a fresh coverage cycle.
    execute(
        "DELETE FROM app_meta WHERE key IN (?, ?, ?)",
        (
            f"campaign:{cid}:group_cursor",
            f"campaign:{cid}:client_cursor",
            f"campaign:{cid}:link_cursor",
        ),
    )
    sync_campaign_schedule(cid)
    set_campaign_pending_product(cid)
    refresh_pending_products()
    row = query("SELECT * FROM campaigns WHERE id = ?", (cid,))
    if row:
        row[0]["client_ids"] = client_ids
        row[0]["batch_ids"] = batch_ids
        row[0]["target_ids"] = target_ids
        row[0]["collection_ids"] = batch_ids
        return row[0]
    return {
        **c.dict(), "id": cid, "status": "isScheduledFor", "posts_sent": 0,
        "client_ids": client_ids, "batch_ids": batch_ids,
        "target_ids": target_ids, "collection_ids": batch_ids,
    }


@app.patch("/campaigns/{cid}")
def update_campaign(cid: int, c: CampaignInput):
    _scoped_or_404("campaigns", cid)
    scheduled = _normalise_time(c.scheduled_time) if c.scheduled_time else None
    frequency = (c.frequency or "").lower() or None
    if c.repeatPost and frequency not in ("daily", "weekly", "monthly"):
        raise HTTPException(status_code=400, detail="repeat campaigns need a daily/weekly/monthly frequency")
    client_ids = _requested_client_ids(c)
    if c.campaign_type == "product_client" and c.target_scope != "all" and not client_ids:
        raise HTTPException(status_code=400, detail="select at least one client")
    scope = "all" if c.campaign_type == "myGroupLink" else (c.target_scope or "single")
    target_ids = _requested_target_ids(c, scope)
    batch_ids = _requested_batch_ids(c, scope)
    if c.campaign_type == "product_group":
        if scope in ("single", "selected"):
            _validate_target_ids(target_ids)
        elif scope in ("batch", "collection"):
            _validate_batch_ids(batch_ids)
    auto_product = 0 if c.campaign_type == "myGroupLink" else (1 if c.auto_product else 0)
    group_id = target_ids[0] if len(target_ids) == 1 else None
    execute(
        "UPDATE campaigns SET name = ?, campaign_type = ?, product_id = ?, group_id = ?, "
        "client_id = ?, my_group_link = ?, scheduled_time = ?, rePost = ?, repeatPost = ?, "
        "frequency = ?, repeat_day = ?, repeat_time = ?, target_scope = ?, auto_product = ?, "
        "batch_size = ?, duration_minutes = ?, capture_replies = ?, capture_dwell_seconds = ? "
        "WHERE id = ? AND COALESCE(account_id, 1) = ?",
        (
            c.name, c.campaign_type, c.product_id, group_id,
            client_ids[0] if len(client_ids) == 1 else None,
            c.my_group_link,
            scheduled, 1 if c.rePost else 0, 1 if c.repeatPost else 0, frequency,
            c.repeat_day, c.repeat_time, scope,
            auto_product, max(0, c.batch_size), max(5, c.duration_minutes),
            1 if c.capture_replies else 0, max(0, min(600, int(c.capture_dwell_seconds or 0))),
            cid, _current_account_id(),
        ),
    )
    _save_campaign_clients(cid, client_ids)
    _save_campaign_targets(cid, target_ids)
    _save_campaign_batches(cid, batch_ids)
    # A changed target scope/batch size starts a fresh coverage cycle.
    execute(
        "DELETE FROM app_meta WHERE key IN (?, ?, ?)",
        (
            f"campaign:{cid}:group_cursor",
            f"campaign:{cid}:client_cursor",
            f"campaign:{cid}:link_cursor",
        ),
    )
    sync_campaign_schedule(cid)
    set_campaign_pending_product(cid)
    refresh_pending_products()
    return {
        "id": cid,
        "client_ids": client_ids,
        "batch_ids": batch_ids,
        "target_ids": target_ids,
        "collection_ids": batch_ids,
    }


@app.delete("/campaigns/{cid}")
def delete_campaign(cid: int):
    _scoped_or_404("campaigns", cid)
    cancel_campaign(cid)
    stop_bot()
    execute("DELETE FROM schedules WHERE campaign_id = ?", (cid,))
    execute("DELETE FROM campaign_clients WHERE campaign_id = ?", (cid,))
    execute("DELETE FROM campaign_targets WHERE campaign_id = ?", (cid,))
    execute("DELETE FROM campaign_target_collections WHERE campaign_id = ?", (cid,))
    execute("DELETE FROM campaign_posts WHERE campaign_id = ?", (cid,))
    execute(
        "DELETE FROM app_meta WHERE key IN (?, ?, ?)",
        (
            f"campaign:{cid}:group_cursor",
            f"campaign:{cid}:client_cursor",
            f"campaign:{cid}:link_cursor",
        ),
    )
    execute("DELETE FROM campaigns WHERE id = ?", (cid,))
    refresh_pending_products()
    return {"deleted": cid}


@app.post("/campaigns/{cid}/start")
def start_campaign(cid: int, background: BackgroundTasks):
    conn = get_conn()
    row = conn.execute(
        "SELECT * FROM campaigns WHERE id = ? AND COALESCE(account_id, 1) = ?",
        (cid, _current_account_id()),
    ).fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="campaign not found")
    campaign = dict(row)
    if campaign["status"] == "isRunning":
        return {"id": cid, "status": "isRunning", "message": "already running"}
    warning = concurrent_run_warning()
    if not try_claim_campaign(cid, _current_account_id()):
        when = defer_campaign(cid)
        return {
            "id": cid,
            "status": "isBusy",
            "message": (
                "Another campaign is running on this account. This campaign was moved "
                f"to the next free slot: {when}."
            ),
            "next_run_at": when,
        }
    background.add_task(run_campaign, cid, _current_account_id())
    return {"id": cid, "status": "isRunning", "warning": warning}


@app.post("/campaigns/{cid}/stop")
def stop_campaign(cid: int):
    # Cooperative cancel + hard kill for this account's profile only.
    _scoped_or_404("campaigns", cid)
    cancel_campaign(cid)
    stop_bot()
    return {"id": cid, "status": "isPosted", "message": "stopping"}


@app.post("/campaigns/{cid}/cancel")
def cancel_campaign_endpoint(cid: int):
    _scoped_or_404("campaigns", cid)
    cancel_campaign(cid)
    stop_bot()
    return {"id": cid, "status": "isPosted", "message": "cancelled"}


@app.get("/campaigns/{cid}/busy")
def campaign_busy(cid: int):
    _scoped_or_404("campaigns", cid)
    return {
        "id": cid,
        "busy": is_any_campaign_running(),
        "recommendation": get_busy_recommendation(),
        "warning": concurrent_run_warning(),
    }


@app.post("/admin/kill-server")
def kill_server():
    """Terminate the bot and shut down the backend process.

    Responds first, then kills browser processes and exits. The dashboard
    shows a stopped screen; only the desktop shortcut can start it again.
    """
    def _die():
        time.sleep(0.5)
        try:
            stop_all_bots()
        except Exception:
            pass
        os._exit(0)

    threading.Thread(target=_die, daemon=True).start()
    return {"ok": True, "message": "Marketing Bot server is shutting down."}


# ── feedback (bug reports / suggestions) ────────────────────────────────
_ALLOWED_SCREENSHOT_EXT = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp"}


def _feedback_row(row: dict) -> dict:
    data = dict(row)
    try:
        data["screenshots"] = json.loads(data.get("screenshots") or "[]")
    except Exception:
        data["screenshots"] = []
    data.setdefault("status", "new")
    return data


@app.get("/feedback", response_model=List[Feedback])
def list_feedback(status: Optional[str] = None):
    sql = "SELECT * FROM feedback"
    params: tuple = ()
    if status:
        sql += " WHERE status = ?"
        params = (status.strip().lower(),)
    sql += " ORDER BY id DESC"
    return [_feedback_row(r) for r in query(sql, params)]


@app.post("/feedback", response_model=Feedback)
def create_feedback(payload: FeedbackInput):
    fid = execute(
        "INSERT INTO feedback (type, severity, title, description, steps, expected, actual, recommended, screenshots, status) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'new')",
        (
            payload.type,
            payload.severity,
            payload.title,
            payload.description,
            payload.steps,
            payload.expected,
            payload.actual,
            payload.recommended,
            json.dumps(payload.screenshots),
        ),
    )
    rows = query("SELECT * FROM feedback WHERE id = ?", (fid,))
    if not rows:
        raise HTTPException(status_code=500, detail="feedback was not persisted")
    return _feedback_row(rows[0])


@app.put("/feedback/{fid}")
def replace_feedback(fid: int, payload: FeedbackInput):
    rows = query("SELECT id FROM feedback WHERE id = ?", (fid,))
    if not rows:
        raise HTTPException(status_code=404, detail="feedback not found")
    execute(
        "UPDATE feedback SET type = ?, severity = ?, title = ?, description = ?, "
        "steps = ?, expected = ?, actual = ?, recommended = ?, screenshots = ?, "
        "updated_at = datetime('now') WHERE id = ?",
        (
            payload.type,
            payload.severity,
            payload.title,
            payload.description,
            payload.steps,
            payload.expected,
            payload.actual,
            payload.recommended,
            json.dumps(payload.screenshots),
            fid,
        ),
    )
    return _feedback_row(query("SELECT * FROM feedback WHERE id = ?", (fid,))[0])


@app.patch("/feedback/{fid}", response_model=Feedback)
def update_feedback(fid: int, payload: FeedbackUpdate):
    rows = query("SELECT id FROM feedback WHERE id = ?", (fid,))
    if not rows:
        raise HTTPException(status_code=404, detail="feedback not found")
    # Reopening (back to new) clears the triage outcome.
    triage_value = None if payload.status == "new" else payload.triage
    execute(
        "UPDATE feedback SET status = ?, triage = ?, updated_at = datetime('now') WHERE id = ?",
        (payload.status, triage_value, fid),
    )
    return _feedback_row(query("SELECT * FROM feedback WHERE id = ?", (fid,))[0])


@app.delete("/feedback/{fid}")
def delete_feedback(fid: int):
    execute("DELETE FROM feedback WHERE id = ?", (fid,))
    return {"deleted": fid}


@app.post("/feedback/screenshot")
async def upload_feedback_screenshot(file: UploadFile = File(...)):
    ext = Path(file.filename or "").suffix.lower()
    if ext not in _ALLOWED_SCREENSHOT_EXT:
        raise HTTPException(status_code=400, detail="Only image files (png, jpg, jpeg, gif, webp, bmp) are allowed")
    if file.content_type and not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Only image files are allowed")

    safe = f"feedback_{uuid.uuid4().hex}{ext}"
    dest = UPLOAD_DIR / safe
    size = 0
    with dest.open("wb") as buffer:
        while True:
            chunk = await file.read(1 << 20)
            if not chunk:
                break
            size += len(chunk)
            if size > 8 * 1024 * 1024:
                buffer.close()
                dest.unlink(missing_ok=True)
                raise HTTPException(status_code=413, detail="Screenshot exceeds 8 MB")
            buffer.write(chunk)
    return {"media_url": f"/uploads/{safe}"}


# ── market reports / capture review ─────────────────────────────────────
_VALID_INTENTS = (
    "price", "availability", "order", "location", "delivery",
    "complaint", "compliment", "greeting", "other", "unclassified",
)


@app.get("/market/reports")
def list_market_reports(limit: int = 50):
    return reports.list_reports(limit)


@app.post("/market/reports")
def create_market_report(payload: Optional[dict] = None):
    payload = payload or {}
    title = str(payload.get("title") or "").strip() or None
    try:
        days = max(1, min(3650, int(payload.get("days", 7))))
    except (TypeError, ValueError):
        days = 7
    campaign_id = payload.get("campaign_id")
    try:
        campaign_id = int(campaign_id) if campaign_id not in (None, "", "all") else None
    except (TypeError, ValueError):
        campaign_id = None
    report = reports.create_report(title, days=days, trigger="manual", campaign_id=campaign_id)
    if not report:
        raise HTTPException(status_code=500, detail="report was not persisted")
    return report


@app.get("/market/reports/{rid}")
def get_market_report(rid: int):
    report = reports.get_report(rid)
    if not report:
        raise HTTPException(status_code=404, detail="report not found")
    return report


@app.delete("/market/reports/{rid}")
def delete_market_report(rid: int):
    if not reports.delete_report(rid):
        raise HTTPException(status_code=404, detail="report not found")
    return {"deleted": rid}


@app.get("/market/reports/{rid}/markdown")
def market_report_markdown(rid: int):
    report = reports.get_report(rid)
    if not report:
        raise HTTPException(status_code=404, detail="report not found")
    return PlainTextResponse(
        reports.markdown_of(report),
        media_type="text/markdown",
        headers={"Content-Disposition": f"attachment; filename=market-report-{rid}.md"},
    )


@app.get("/market/reports/{rid}/csv")
def market_report_csv(rid: int):
    report = reports.get_report(rid)
    if not report:
        raise HTTPException(status_code=404, detail="report not found")
    return PlainTextResponse(
        reports.csv_of(report),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=market-report-{rid}.csv"},
    )


@app.get("/market/reports/{rid}/pdf")
def market_report_pdf(rid: int):
    report = reports.get_report(rid)
    if not report:
        raise HTTPException(status_code=404, detail="report not found")
    try:
        pdf = reports.pdf_of(report)
    except Exception as exc:
        log("error", f"market report {rid} PDF render failed: {exc}", "reports")
        raise HTTPException(status_code=500, detail="PDF rendering failed")
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=market-report-{rid}.pdf"},
    )


@app.get("/market/review")
def market_review_queue(limit: int = 50):
    limit = max(1, min(200, int(limit or 50)))
    return query(
        "SELECT m.id, m.group_id, g.name AS group_name, m.sender, m.text, "
        "       m.captured_at, m.intent, m.sentiment, m.topics "
        "FROM group_messages m LEFT JOIN groups g ON g.id = m.group_id "
        "WHERE m.spam_flag = 1 AND m.reviewed = 0 AND COALESCE(m.account_id, 1) = ? "
        "ORDER BY m.captured_at DESC LIMIT ?",
        (_current_account_id(), limit),
    )


@app.post("/market/review/{mid}")
def market_review_message(mid: int, payload: dict):
    action = str((payload or {}).get("action") or "").lower()
    if action == "spam":
        execute(
            "UPDATE group_messages SET spam_flag = 1, reviewed = 1 "
            "WHERE id = ? AND COALESCE(account_id, 1) = ?",
            (mid, _current_account_id()),
        )
    elif action == "clean":
        execute(
            "UPDATE group_messages SET spam_flag = 0, reviewed = 1 "
            "WHERE id = ? AND COALESCE(account_id, 1) = ?",
            (mid, _current_account_id()),
        )
    elif action == "keep":
        execute(
            "UPDATE group_messages SET reviewed = 1 "
            "WHERE id = ? AND COALESCE(account_id, 1) = ?",
            (mid, _current_account_id()),
        )
    else:
        raise HTTPException(status_code=400, detail="action must be spam|clean|keep")
    return {"ok": True}


@app.get("/market/unclassified")
def market_unclassified_queue(limit: int = 50):
    limit = max(1, min(200, int(limit or 50)))
    return query(
        "SELECT m.id, m.group_id, g.name AS group_name, m.sender, m.text, "
        "       m.captured_at, m.intent, m.sentiment, m.topics "
        "FROM group_messages m LEFT JOIN groups g ON g.id = m.group_id "
        "WHERE m.intent = 'unclassified' AND m.reviewed = 0 "
        "AND COALESCE(m.account_id, 1) = ? "
        "ORDER BY m.captured_at DESC LIMIT ?",
        (_current_account_id(), limit),
    )


@app.post("/market/classify/{mid}")
def market_classify_message(mid: int, payload: dict):
    intent = str((payload or {}).get("intent") or "").lower()
    if intent not in _VALID_INTENTS:
        raise HTTPException(status_code=400, detail=f"intent must be one of {', '.join(_VALID_INTENTS)}")
    execute(
        "UPDATE group_messages SET intent = ?, reviewed = 1 "
        "WHERE id = ? AND COALESCE(account_id, 1) = ?",
        (intent, mid, _current_account_id()),
    )
    return {"ok": True}


@app.get("/market/vault")
def market_vault_list():
    return query(
        "SELECT v.id, v.normalized_link, v.source, v.group_id, g.name AS group_name, "
        "       v.first_seen, v.last_seen, v.seen_count "
        "FROM group_link_vault v LEFT JOIN groups g ON g.id = v.group_id "
        "WHERE COALESCE(v.account_id, 1) = ? "
        "ORDER BY v.last_seen DESC LIMIT 200",
        (_current_account_id(),),
    )


@app.delete("/market/vault/{vid}")
def market_vault_delete(vid: int):
    execute(
        "DELETE FROM group_link_vault WHERE id = ? AND COALESCE(account_id, 1) = ?",
        (vid, _current_account_id()),
    )
    return {"deleted": vid}


# ── live run state ──────────────────────────────────────────────────────
def _parse_run_dt(value: Optional[str]) -> Optional[datetime]:
    if not value:
        return None
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M", "%Y-%m-%dT%H:%M:%S"):
        try:
            return datetime.strptime(value, fmt)
        except ValueError:
            continue
    return None


def _elapsed_seconds(started_at: Optional[str], finished_at: Optional[str] = None) -> Optional[int]:
    start = _parse_run_dt(started_at)
    if not start:
        return None
    end = _parse_run_dt(finished_at) or datetime.now()
    return max(0, int((end - start).total_seconds()))


def _product_payload(run: dict) -> Optional[dict]:
    pid = run.get("product_id")
    name = run.get("product_name")
    if not pid and not name:
        return None
    payload = {"id": pid, "name": name, "link": None, "has_media": False}
    if pid:
        rows = query(
            "SELECT link, media_url FROM products WHERE id = ? AND COALESCE(account_id, 1) = ?",
            (pid, _current_account_id()),
        )
        if rows:
            payload["link"] = rows[0].get("link")
            payload["has_media"] = bool(rows[0].get("media_url"))
    return payload


def _current_target_payload(run: dict) -> Optional[dict]:
    run_id = run.get("id")
    row = None
    if run_id and run.get("current_target_id") is not None:
        rows = query(
            "SELECT * FROM campaign_run_targets WHERE run_id = ? AND target_type = ? AND target_id = ?",
            (run_id, run.get("target_type") or "group", run["current_target_id"]),
        )
        row = rows[0] if rows else None
    if row is None and run_id:
        rows = query(
            "SELECT * FROM campaign_run_targets WHERE run_id = ? AND status = 'current' "
            "ORDER BY id DESC LIMIT 1",
            (run_id,),
        )
        row = rows[0] if rows else None
    if row is None and run.get("current_target_name"):
        row = {
            "target_type": run.get("target_type"),
            "target_id": run.get("current_target_id"),
            "target_name": run.get("current_target_name"),
            "attempts": 0,
            "message": None,
            "source_name": None,
            "status": "current",
        }
    if not row:
        return None
    payload = {
        "type": row.get("target_type"),
        "id": row.get("target_id"),
        "name": row.get("target_name"),
        "source_name": row.get("source_name"),
        "attempts": row.get("attempts") or 0,
        "message": row.get("message"),
        "status": row.get("status"),
    }
    if payload["type"] == "group" and payload["id"]:
        groups = query(
            "SELECT failures, total_misses, isPostedProductToday, n, is_silenced FROM groups "
            "WHERE id = ? AND COALESCE(account_id, 1) = ?",
            (payload["id"], _current_account_id()),
        )
        if groups:
            g = groups[0]
            payload.update(
                failures=g.get("failures") or 0,
                total_misses=g.get("total_misses") or 0,
                daily_count=g.get("isPostedProductToday") or 0,
                daily_cap=g.get("n") or 1,
                is_silenced=bool(g.get("is_silenced")),
            )
    return payload


def _run_payload(run: dict, include_preview: bool = True) -> dict:
    product = _product_payload(run)
    preview_count = 0
    if include_preview:
        campaigns = query(
            "SELECT * FROM campaigns WHERE id = ? AND COALESCE(account_id, 1) = ?",
            (run["campaign_id"], _current_account_id()),
        )
        if campaigns:
            try:
                preview_count = len(preview_remaining(campaigns[0], run_id=run["id"]))
            except Exception:
                preview_count = 0
    counts = {
        "total": int(run.get("total_targets") or 0),
        "processed": int(run.get("processed") or 0),
        "sent": int(run.get("sent") or 0),
        "failed": int(run.get("failed") or 0),
        "skipped": int(run.get("skipped") or 0),
        "remaining": int(run.get("remaining") or 0),
        "preview": preview_count,
    }
    payload = {
        "id": run["id"],
        "campaign_id": run["campaign_id"],
        "campaign_name": run.get("campaign_name"),
        "campaign_type": run.get("campaign_type"),
        "status": run.get("status"),
        "phase": run.get("phase"),
        "product": product,
        "source": product if run.get("campaign_type") == "myGroupLink" else None,
        "current_target": _current_target_payload(run),
        "counts": counts,
        "skip_requested": bool(run.get("skip_requested")),
        "cycle_complete": bool(run.get("cycle_complete")),
        "error": run.get("error"),
        "started_at": run.get("started_at"),
        "finished_at": run.get("finished_at"),
        "last_update": run.get("last_update"),
        "elapsed_seconds": _elapsed_seconds(run.get("started_at"), run.get("finished_at")),
    }
    return payload


@app.get("/live/connection")
def live_connection():
    return get_connection_state()


@app.get("/live/active")
def live_active():
    connection = get_connection_state()
    run = run_state.get_active_run()
    if not run:
        recent = run_state.list_runs(limit=1)
        last_payload = _run_payload(recent[0]) if recent else None
        return {
            "active": False,
            "run": None,
            "last_run": last_payload,
            "connection": connection,
        }
    return {
        "active": True,
        "run": _run_payload(run),
        "last_run": None,
        "connection": connection,
    }


@app.get("/live/runs")
def live_runs(limit: int = 20, campaign_id: Optional[int] = None):
    return [_run_payload(run) for run in run_state.list_runs(limit=limit, campaign_id=campaign_id)]


@app.get("/live/runs/{run_id}")
def live_run_detail(run_id: int):
    run = run_state.get_run(run_id)
    if not run:
        raise HTTPException(status_code=404, detail="run not found")
    return {
        "run": _run_payload(run),
        "targets": run_state.list_run_targets(run_id),
        "events": run_state.list_run_events(run_id, limit=200),
    }


@app.get("/live/runs/{run_id}/targets")
def live_run_targets(run_id: int, status: Optional[str] = None):
    if not run_state.get_run(run_id):
        raise HTTPException(status_code=404, detail="run not found")
    return run_state.list_run_targets(run_id, status=status)


@app.get("/live/runs/{run_id}/events")
def live_run_events(run_id: int, after_id: int = 0, limit: int = 200):
    if not run_state.get_run(run_id):
        raise HTTPException(status_code=404, detail="run not found")
    return run_state.list_run_events(run_id, after_id=after_id, limit=limit)


@app.get("/live/campaigns/{cid}/remaining")
def live_campaign_remaining(cid: int):
    campaigns = query(
        "SELECT * FROM campaigns WHERE id = ? AND COALESCE(account_id, 1) = ?",
        (cid, _current_account_id()),
    )
    if not campaigns:
        raise HTTPException(status_code=404, detail="campaign not found")
    run = run_state.get_active_run(campaign_id=cid)
    run_id = run["id"] if run else None
    current = run_state.list_run_targets(run_id, status="pending,current") if run_id else []
    preview = preview_remaining(campaigns[0], run_id=run_id)
    return {
        "campaign_id": cid,
        "run_id": run_id,
        "current": current,
        "preview": preview,
        "total": len(current) + len(preview),
    }


# ── live dataflow payload ───────────────────────────────────────────────
# Contract for GET /live/db (v = 1):
# { v, ts, pools[], flows[], events[], runs{}, steps[], db{}, scheduler_tick_seconds }
# - pools: health probes with id/label/status/percent/detail (relative load)
# - flows: one entry per latest run with sent rate in the last 60s
# - events: the latest 25 run events (oldest first, ring-buffer cap on client)
# - steps: failure counts grouped by the step=... token from TARGET FAILED lines
# - db: raw counts and the sqlite file size
# Unknown keys are ignored by clients; missing optional keys default. v mismatch
# means a compat notice, never an exception.
ACTIVE_RUN_STATUSES = (
    "starting",
    "running",
    "paused",
    "waiting_login",
    "waiting_qr",
    "reconnecting",
)


def _fmt_bytes_live(n: int) -> str:
    if n < 1024:
        return f"{n} B"
    if n < 1024 * 1024:
        return f"{n / 1024:.1f} KB"
    if n < 1024 * 1024 * 1024:
        return f"{n / (1024 * 1024):.1f} MB"
    return f"{n / (1024 * 1024 * 1024):.2f} GB"


@app.get("/live/db", response_model=LiveDbPayload)
def get_live_db():
    # App-wide convention: SQLite datetime('now') is UTC. Match it, or rate windows skew.
    cutoff_60 = (datetime.utcnow() - timedelta(seconds=60)).strftime("%Y-%m-%d %H:%M:%S")

    aid = _current_account_id()
    rows = query(
        "SELECT * FROM campaign_runs WHERE COALESCE(account_id, 1) = ? "
        "ORDER BY id DESC LIMIT 1",
        (aid,),
    )
    latest = rows[0] if rows else None
    is_active = bool(latest) and str(latest.get("status") or "") in ACTIVE_RUN_STATUSES

    run_id = int(latest["id"]) if latest else None
    sent_1m = (
        int(query(
            "SELECT COUNT(*) AS c FROM campaign_run_events WHERE run_id = ? "
            "AND message LIKE ? AND created_at >= ?",
            (run_id, "%MESSAGE SENT SUCCESSFULLY%", cutoff_60),
        )[0]["c"])
        if run_id
        else 0
    )
    failed_1m = (
        int(query(
            "SELECT COUNT(*) AS c FROM campaign_run_events WHERE run_id = ? "
            "AND message LIKE ? AND created_at >= ?",
            (run_id, "%TARGET FAILED%", cutoff_60),
        )[0]["c"])
        if run_id
        else 0
    )
    events_rate = (
        int(query(
            "SELECT COUNT(*) AS c FROM campaign_run_events WHERE run_id = ? AND created_at >= ?",
            (run_id, cutoff_60),
        )[0]["c"])
        if run_id
        else 0
    )
    logs_1m = int(query(
        "SELECT COUNT(*) AS c FROM logs WHERE created_at >= ? AND COALESCE(account_id, 1) = ?",
        (cutoff_60, aid),
    )[0]["c"])

    total = int(latest.get("total_targets") or 0) if latest else 0
    processed = int(latest.get("processed") or 0) if latest else 0
    sent = int(latest.get("sent") or 0) if latest else 0
    failed = int(latest.get("failed") or 0) if latest else 0
    skipped = int(latest.get("skipped") or 0) if latest else 0
    remaining = int(latest.get("remaining") or 0) if latest else 0
    preview = 0
    if latest:
        try:
            campaigns = query(
                "SELECT * FROM campaigns WHERE id = ? AND COALESCE(account_id, 1) = ?",
                (latest["campaign_id"], aid),
            )
            if campaigns:
                preview = len(preview_remaining(campaigns[0], run_id=latest["id"]))
        except Exception:
            preview = 0

    state = get_connection_state()
    conn_state = state.get("state") or "unknown"
    if conn_state == "connected":
        wa = ("ok", 100.0, "WhatsApp session is connected")
    elif conn_state in ("waiting_qr", "waiting_login"):
        wa = ("warning", 40.0, "WhatsApp is waiting for a QR scan or re-login")
    elif conn_state in ("disconnected", "error"):
        wa = ("critical", 0.0, f"WhatsApp is not usable ({conn_state})")
    elif conn_state == "reconnecting":
        wa = ("warning", 30.0, "WhatsApp is reconnecting")
    elif conn_state in ("launching", "loading"):
        wa = ("warning", 60.0, "WhatsApp is loading")
    else:
        wa = ("idle", 10.0, "No WhatsApp browser is running")

    if is_active and total > 0:
        pct = round(100.0 * remaining / total, 1)
        q_status = "critical" if pct >= 90 else "warning" if pct >= 50 else "ok"
        q_detail = f"{remaining} of {total} targets still queued"
    elif is_active:
        pct = 100.0
        q_status = "warning"
        q_detail = "run reported no targets yet"
    else:
        pct = 0.0
        q_status = "ok"
        q_detail = "no run is in progress"

    step_rows = []
    if run_id:
        raw_steps = query(
            "SELECT message FROM campaign_run_events WHERE run_id = ? "
            "AND message LIKE ? ORDER BY id DESC LIMIT 500",
            (run_id, "%TARGET FAILED | step=%"),
        )
        counts: Dict[str, int] = {}
        for row in raw_steps:
            message = str(row["message"])
            marker = "step="
            pos = message.find(marker)
            if pos == -1:
                continue
            step = message[pos + len(marker):].split(" ", 1)[0].strip(" |")
            if not step:
                continue
            counts[step] = counts.get(step, 0) + 1
        step_rows = [
            LiveDbStepFailure(step=step, count=count)
            for step, count in sorted(counts.items(), key=lambda item: item[1], reverse=True)
        ]

    try:
        db_bytes = int(os.path.getsize(DB_PATH))
    except OSError:
        db_bytes = 0

    def _count(table: str) -> int:
        return int(
            query(
                f"SELECT COUNT(*) AS c FROM {table} WHERE COALESCE(account_id, 1) = ?",
                (aid,),
            )[0]["c"]
        )

    pools = [
        LiveDbHealth(id="whatsapp", label="WhatsApp session", status=wa[0], percent=wa[1], detail=wa[2]),
        LiveDbHealth(id="run_queue", label="Active run queue", status=q_status, percent=pct, detail=q_detail),
        LiveDbHealth(
            id="writes",
            label="Log write rate",
            status="ok" if logs_1m <= 60 else "warning",
            percent=float(min(100, logs_1m)),
            detail=f"{logs_1m} log line(s) in the last 60s",
        ),
        LiveDbHealth(
            id="db_size",
            label="SQLite database",
            status="ok",
            percent=0.0,
            detail=_fmt_bytes_live(db_bytes),
        ),
    ]

    flows: List[LiveDbFlow] = []
    if latest:
        run_status = str(latest.get("status") or "idle")
        flows.append(
            LiveDbFlow(
                id="run",
                label=str(latest.get("campaign_name") or f"Run #{latest['id']}"),
                sent_per_min=float(sent_1m),
                failed_1m=failed_1m,
                total=total,
                processed=processed,
                status=run_status,
            )
        )

    events: List[LiveDbEvent] = []
    if run_id:
        raw_events = query(
            "SELECT id, level, event_type, message, created_at "
            "FROM campaign_run_events WHERE run_id = ? ORDER BY id DESC LIMIT 25",
            (run_id,),
        )
        raw_events = list(reversed(raw_events))
        for row in raw_events:
            events.append(
                LiveDbEvent(
                    id=int(row["id"]) if row.get("id") is not None else None,
                    level=str(row.get("level") or "info"),
                    event_type=str(row.get("event_type") or "progress"),
                    message=str(row.get("message") or ""),
                    created_at=str(row.get("created_at")) if row.get("created_at") else None,
                )
            )

    return LiveDbPayload(
        v=1,
        ts=datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        pools=pools,
        flows=flows,
        events=events,
        runs=LiveDbRun(
            active=is_active,
            run_id=run_id,
            campaign_name=str(latest.get("campaign_name")) if latest and latest.get("campaign_name") else None,
            status=str(latest.get("status")) if latest else None,
            phase=str(latest.get("phase")) if latest else None,
            total=total,
            processed=processed,
            sent=sent,
            failed=failed,
            skipped=skipped,
            remaining=remaining,
            preview=preview,
        ),
        steps=step_rows,
        db={
            "bytes": db_bytes,
            "log_rows": _count("logs"),
            "run_rows": _count("campaign_runs"),
            "target_rows": _count("campaign_run_targets"),
            "event_rows": _count("campaign_run_events"),
            "events_rate_1m": events_rate,
            "logs_rate_1m": logs_1m,
        },
        scheduler_tick_seconds=app_settings.get_int("scheduler_tick_seconds", 5),
    )


@app.post("/campaigns/{cid}/skip-current")
def skip_current_group(cid: int):
    run = run_state.get_active_run(campaign_id=cid)
    if not run:
        raise HTTPException(status_code=409, detail="This campaign is not running.")
    target = _current_target_payload(run)
    if not target:
        raise HTTPException(
            status_code=409,
            detail="There is no current target to skip right now; the runner will pick one up shortly.",
        )
    run_state.request_skip(cid)
    run_state.record_event(
        run["id"],
        "info",
        "progress",
        f"Skip requested for '{target.get('name')}'; it will move to the next target",
        target_type=target.get("type"),
        target_id=target.get("id"),
        target_name=target.get("name"),
        campaign_id=cid,
    )
    return {
        "ok": True,
        "message": "Skip requested; will move to the next group as soon as the current step allows.",
        "run_id": run["id"],
        "target": target,
    }


# ── automation settings ─────────────────────────────────────────────────
@app.get("/settings")
def get_settings():
    return {"values": app_settings.get_values(), "schema": app_settings.get_schema()}


@app.patch("/settings")
def update_settings(payload: dict):
    raw = payload.get("values") if isinstance(payload.get("values"), dict) else payload
    if not isinstance(raw, dict) or not raw:
        raise HTTPException(status_code=400, detail="provide at least one setting value")
    try:
        values = app_settings.update_settings(raw)
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return {"values": values, "schema": app_settings.get_schema()}


# ── saved session / QR control ──────────────────────────────────────────
@app.get("/session/status")
def get_session_status():
    return session_status()


@app.post("/session/reset")
def reset_saved_session():
    return reset_session()


@app.get("/session/qr")
def get_session_qr():
    return session_qr()


@app.post("/session/show-browser")
def show_session_browser():
    return show_browser()


@app.post("/session/use-headless")
def use_session_headless():
    return use_headless()


@app.post("/session/use-headed")
def use_session_headed():
    return use_headed()


# ── maintenance ─────────────────────────────────────────────────────────
@app.get("/maintenance/stats")
def get_maintenance_stats():
    return maintenance.stats()


@app.post("/maintenance/clear-logs")
def clear_maintenance_logs():
    return maintenance.clear_logs()


@app.post("/maintenance/clear-runs")
def clear_maintenance_runs():
    return maintenance.clear_finished_runs()


@app.post("/maintenance/clear-debug")
def clear_maintenance_debug():
    return maintenance.clear_debug_files()


@app.post("/maintenance/clear-all")
def clear_maintenance_all():
    return maintenance.clear_all_safe()


@app.post("/maintenance/cleanup-now")
def run_retention_cleanup_now():
    days = app_settings.get_int("retention_days", 30)
    return maintenance.retention_cleanup(days)


# ── schedules ───────────────────────────────────────────────────────────
@app.get("/schedules", response_model=List[Schedule])
def list_schedules():
    return query(
        "SELECT s.*, c.name AS campaign_name, c.frequency AS frequency, c.repeatPost AS repeatPost "
        "FROM schedules s LEFT JOIN campaigns c ON c.id = s.campaign_id "
        "WHERE COALESCE(s.account_id, 1) = ? ORDER BY s.start_time",
        (_current_account_id(),),
    )


def _normalise_time(value: str) -> str:
    """Accept both datetime-local ('2026-12-01T09:00') and plain values."""
    return value.replace("T", " ")


@app.post("/schedules", response_model=Schedule)
def create_schedule(s: ScheduleBase):
    _scoped_or_404("campaigns", s.campaign_id)
    start_time = _normalise_time(s.start_time)
    end_time = _normalise_time(s.end_time)
    if not check_schedule_conflicts(start_time, end_time):
        raise HTTPException(status_code=409, detail="time slot overlaps with an existing schedule")
    start = parse_dt(start_time)
    end = parse_dt(end_time)
    if not start or not end or end <= start:
        raise HTTPException(status_code=400, detail="end time must be after start time")
    execute(
        "UPDATE campaigns SET scheduled_time = ?, duration_minutes = ?, next_run_at = ? "
        "WHERE id = ? AND COALESCE(account_id, 1) = ?",
        (
            fmt_dt(start), int((end - start).total_seconds() // 60), fmt_dt(start),
            s.campaign_id, _current_account_id(),
        ),
    )
    sync_campaign_schedule(s.campaign_id)
    row = query(
        "SELECT s.*, c.name AS campaign_name, c.frequency AS frequency, c.repeatPost AS repeatPost "
        "FROM schedules s LEFT JOIN campaigns c ON c.id = s.campaign_id WHERE s.campaign_id = ? "
        "AND COALESCE(s.account_id, 1) = ?",
        (s.campaign_id, _current_account_id()),
    )
    if row:
        return row[0]
    raise HTTPException(status_code=400, detail="could not create schedule")


@app.patch("/schedules/{sid}")
def update_schedule(sid: int, s: ScheduleBase):
    _scoped_or_404("schedules", sid)
    _scoped_or_404("campaigns", s.campaign_id)
    start_time = _normalise_time(s.start_time)
    end_time = _normalise_time(s.end_time)
    if not check_schedule_conflicts(start_time, end_time, exclude_schedule_id=sid):
        raise HTTPException(status_code=409, detail="time slot overlaps with an existing schedule")
    start = parse_dt(start_time)
    end = parse_dt(end_time)
    if not start or not end or end <= start:
        raise HTTPException(status_code=400, detail="end time must be after start time")
    execute(
        "UPDATE campaigns SET scheduled_time = ?, duration_minutes = ?, next_run_at = ? "
        "WHERE id = ? AND COALESCE(account_id, 1) = ?",
        (
            fmt_dt(start), int((end - start).total_seconds() // 60), fmt_dt(start),
            s.campaign_id, _current_account_id(),
        ),
    )
    sync_campaign_schedule(s.campaign_id)
    return {"id": sid}


@app.delete("/schedules/{sid}")
def delete_schedule(sid: int):
    _scoped_or_404("schedules", sid)
    conn = get_conn()
    row = conn.execute(
        "SELECT campaign_id FROM schedules WHERE id = ? AND COALESCE(account_id, 1) = ?",
        (sid, _current_account_id()),
    ).fetchone()
    conn.close()
    if row:
        execute(
            "UPDATE campaigns SET scheduled_time = NULL, next_run_at = NULL, repeatPost = 0 WHERE id = ?",
            (row["campaign_id"],),
        )
        execute("DELETE FROM schedules WHERE campaign_id = ?", (row["campaign_id"],))
    return {"deleted": sid}


# ── analytics ───────────────────────────────────────────────────────────
@app.get("/analytics")
def get_analytics():
    aid = _current_account_id()
    conn = get_conn()
    total = conn.execute(
        "SELECT COALESCE(SUM(posts_sent), 0) FROM analytics WHERE COALESCE(account_id, 1) = ?",
        (aid,),
    ).fetchone()[0]
    groups = conn.execute(
        "SELECT COALESCE(SUM(groups_reached), 0) FROM analytics WHERE COALESCE(account_id, 1) = ?",
        (aid,),
    ).fetchone()[0]
    campaigns = conn.execute(
        "SELECT COUNT(DISTINCT campaign_id) FROM campaign_posts "
        "WHERE status = 'sent' AND COALESCE(account_id, 1) = ?",
        (aid,),
    ).fetchone()[0]
    rows = conn.execute(
        "SELECT * FROM analytics WHERE COALESCE(account_id, 1) = ? "
        "ORDER BY date DESC LIMIT 7",
        (aid,),
    ).fetchall()
    conn.close()
    return {
        "total_posts": total,
        "total_groups_reached": groups,
        "campaigns_run": campaigns,
        "recent": [dict(r) for r in rows],
    }


# ── group seed import ───────────────────────────────────────────────────
@app.post("/admin/seed-groups")
def run_group_seed():
    return seed_groups()


@app.post("/admin/seed-groups/upload")
async def upload_group_seed(file: UploadFile = File(...)):
    raw = await file.read()
    try:
        data = json.loads(raw.decode("utf-8"))
    except Exception:
        raise HTTPException(status_code=400, detail="seed file must be valid JSON")
    if not (data.get("core") or data.get("marketing")):
        raise HTTPException(status_code=400, detail="seed file needs a non-empty 'core' or 'marketing' list")
    SEED_JSON.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    return seed_groups()


# ── product seed import ─────────────────────────────────────────────────
@app.post("/admin/seed-products")
def run_product_seed(
    dry_run: bool = False,
    preserve_status: bool = False,
    all_pending: bool = False,
):
    return seed_products(
        dry_run=dry_run,
        preserve_status=preserve_status,
        all_pending=all_pending,
    )


# ── uploads ─────────────────────────────────────────────────────────────
@app.post("/upload")
async def upload_image(file: UploadFile = File(...)):
    dest = UPLOAD_DIR / Path(file.filename or "upload").name
    with dest.open("wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    return {"media_url": f"/uploads/{dest.name}"}


# ── UI (single-origin: same server as the API) ─────────────────────────
if FRONTEND_DIST.is_dir():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    # The desktop shortcut builds frontend/dist and loads it from this server.
    # The catch-all is registered last so every API route above wins. It:
    #   - rejects path traversal outside FRONTEND_DIST,
    #   - revalidates index.html so a fresh build appears immediately,
    #   - caches hashed /assets files aggressively,
    #   - falls back to index.html for client-side routes.
    _dist_root = FRONTEND_DIST.resolve()
    _index_file = (_dist_root / "index.html").resolve()
    _assets_root = (_dist_root / "assets").resolve()

    @app.get("/")
    def serve_root():
        return FileResponse(_index_file, headers={"Cache-Control": "no-cache"})

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        candidate = (_dist_root / full_path).resolve()
        try:
            candidate.relative_to(_dist_root)
        except ValueError:
            raise HTTPException(status_code=404)
        if candidate.is_file() and candidate != _index_file:
            headers = {}
            if candidate.is_relative_to(_assets_root):
                headers["Cache-Control"] = "public, max-age=31536000, immutable"
            elif candidate.name in {"sw.js", "manifest.webmanifest"}:
                headers["Cache-Control"] = "no-cache"
            if candidate.name == "sw.js":
                headers["Service-Worker-Allowed"] = "/"
            return FileResponse(candidate, headers=headers)
        return FileResponse(_index_file, headers={"Cache-Control": "no-cache"})


def set_campaign_status(cid: int, status: str) -> None:
    execute("UPDATE campaigns SET status = ? WHERE id = ?", (status, cid))


def set_campaign_busy(cid: int) -> None:
    set_campaign_status(cid, "isBusy")


def _open_browser():
    time.sleep(3)
    webbrowser.open(f"http://{API_HOST}:{API_PORT}")


if __name__ == "__main__":
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        sock.bind((API_HOST, API_PORT))
    except OSError:
        sock.close()
        # Another instance is already serving; open exactly one new tab.
        webbrowser.open(f"http://{API_HOST}:{API_PORT}")
    else:
        sock.close()
        threading.Thread(target=_open_browser, daemon=True).start()
        uvicorn.run(app, host=API_HOST, port=API_PORT, log_config=None)
