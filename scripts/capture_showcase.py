"""Capture the public showcase screenshots with clearly illustrative fixtures.

The real dashboard talks to the local FastAPI backend and may contain private
workspace data. This script drives the built React UI in Chromium while
intercepting API routes with sample fixtures, so GitHub Pages screenshots are
deterministic, safe to publish, and can be regenerated on every update.

Usage:
    backend/venv/Scripts/python.exe scripts/capture_showcase.py \
        --base-url http://127.0.0.1:4173 --out site/screenshots

For CI (no local venv), install playwright + chromium in the job and run the
same command against `vite preview`.
"""

from __future__ import annotations

import argparse
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright


def wall_clock(value: datetime) -> str:
    return value.strftime("%Y-%m-%d %H:%M:%S")


def build_fixtures() -> dict[str, Any]:
    now = datetime.now()

    products = [
        {"id": index, "status": "isPosted" if index <= 18 else "isPending" if index <= 24 else "isNotPosted"}
        for index in range(1, 33)
    ]
    targets = [
        {
            "id": index,
            "is_active": index > 6,
            "is_silenced": index in (4, 18, 31),
        }
        for index in range(1, 49)
    ]
    clients = [{"id": index} for index in range(1, 87)]

    schedule_times = [
        now + timedelta(hours=2, minutes=15),
        (now + timedelta(days=1)).replace(hour=9, minute=0, second=0, microsecond=0),
        (now + timedelta(days=3)).replace(hour=14, minute=30, second=0, microsecond=0),
    ]
    schedules = [
        {
            "id": 1,
            "campaign_id": 101,
            "campaign_name": "Weekend Home Essentials",
            "start_time": wall_clock(schedule_times[0]),
            "end_time": wall_clock(schedule_times[0] + timedelta(hours=2)),
            "repeatPost": False,
            "frequency": None,
        },
        {
            "id": 2,
            "campaign_id": 102,
            "campaign_name": "New Arrivals — Home",
            "start_time": wall_clock(schedule_times[1]),
            "end_time": wall_clock(schedule_times[1] + timedelta(hours=3)),
            "repeatPost": True,
            "frequency": "daily",
        },
        {
            "id": 3,
            "campaign_id": 103,
            "campaign_name": "Festive Gift Guide",
            "start_time": wall_clock(schedule_times[2]),
            "end_time": wall_clock(schedule_times[2] + timedelta(hours=4)),
            "repeatPost": False,
            "frequency": None,
        },
    ]

    campaigns = [
        {
            "id": 101,
            "name": "Weekend Home Essentials",
            "status": "isRunning",
            "next_run_at": wall_clock(schedule_times[0]),
            "repeatPost": False,
        },
        {
            "id": 102,
            "name": "New Arrivals — Home",
            "status": "isScheduledFor",
            "next_run_at": wall_clock(schedule_times[1]),
            "repeatPost": True,
            "frequency": "daily",
        },
        {
            "id": 103,
            "name": "Festive Gift Guide",
            "status": "isScheduledFor",
            "next_run_at": wall_clock(schedule_times[2]),
            "repeatPost": False,
        },
        {"id": 104, "name": "Weekday Kitchen Restock", "status": "isScheduledFor", "repeatPost": True, "frequency": "weekly"},
        {"id": 105, "name": "Best Sellers", "status": "isPosted", "repeatPost": False},
        {"id": 106, "name": "Clearance Picks", "status": "isPaused", "repeatPost": False},
    ] + [{"id": 200 + index, "name": f"Past campaign {index}", "status": "isPosted"} for index in range(1, 9)]

    feedback = [
        {"id": index, "status": "new" if index <= 4 else "triaged" if index <= 13 else "done"}
        for index in range(1, 26)
    ]

    logs = []
    for index in range(1, 101):
        level = "error" if index in (17, 58) else "warning" if index in (22, 63, 91) else "info"
        logs.append({"id": index, "level": level, "message": "sample log line"})

    scope = {
        "workspace_id": 1,
        "account_id": 1,
        "workspace_name": "Demo Workspace",
        "account_label": "Demo Store",
        "platform": "whatsapp",
        "auth_mode": "qr",
        "session_dir": "/sessions/demo-store",
        "is_demo": False,
        "accounts": [
            {
                "id": 1,
                "workspace_id": 1,
                "platform": "whatsapp",
                "label": "Demo Store",
                "auth_mode": "qr",
                "credentials_ref": None,
                "session_dir": "/sessions/demo-store",
                "is_demo": False,
                "platform_label": "WhatsApp",
                "platform_badge": "WA",
                "connection_state": "connected",
            }
        ],
        "workspaces": [
            {"id": 1, "name": "Demo Workspace", "slug": "demo", "account_count": 1},
            {"id": 2, "name": "Second Workspace", "slug": "second", "account_count": 1},
        ],
    }

    return {
        "/scope": scope,
        "/settings": {"values": {"connection_poll_ms": 5000}, "schema": []},
        "/live/connection": {"state": "connected", "message": "WhatsApp Web connected"},
        "/version": {"version": "0.1.0", "status": "ok", "repo": "AbelShikanda/mark1"},
        "/updates/check": {
            "current_version": "0.1.0",
            "latest_version": "0.2.0",
            "update_available": True,
            "release_name": "Product tour, PWA and update centre",
            "release_url": "https://github.com/AbelShikanda/mark1/releases",
            "published_at": wall_clock(now - timedelta(days=1)).replace(" ", "T") + "Z",
            "notes": "Adds the Overview command centre, installable app experience, desktop shortcut prompt and manual update notifications.",
            "status": "ok",
            "message": None,
            "repo": "AbelShikanda/mark1",
            "checked_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        },
        "/live/db": {
            "v": 1,
            "ts": wall_clock(now),
            "pools": [
                {
                    "id": "whatsapp",
                    "label": "WhatsApp session",
                    "status": "ok",
                    "percent": 100.0,
                    "detail": "WhatsApp session is connected",
                },
                {
                    "id": "run_queue",
                    "label": "Active run queue",
                    "status": "ok",
                    "percent": 40.0,
                    "detail": "1 campaign is running",
                },
                {
                    "id": "writes",
                    "label": "Log write rate",
                    "status": "ok",
                    "percent": 3.0,
                    "detail": "2 log lines in the last 60s",
                },
                {
                    "id": "db_size",
                    "label": "SQLite database",
                    "status": "ok",
                    "percent": 4.0,
                    "detail": "38.0 MB",
                },
            ],
            "flows": [],
            "events": [
                {
                    "id": 1101,
                    "level": "info",
                    "event_type": "target_opening",
                    "message": "Posting 'Woven Storage Basket' to 'Demo Group 01'",
                    "created_at": wall_clock(now - timedelta(seconds=75)),
                },
                {
                    "id": 1102,
                    "level": "info",
                    "event_type": "progress",
                    "message": "[result] MESSAGE SENT SUCCESSFULLY | target=Demo Group 01 | total=12.4s",
                    "created_at": wall_clock(now - timedelta(seconds=64)),
                },
                {
                    "id": 1103,
                    "level": "info",
                    "event_type": "target_sent",
                    "message": "Sent to Demo Group 02",
                    "created_at": wall_clock(now - timedelta(seconds=48)),
                },
                {
                    "id": 1104,
                    "level": "warning",
                    "event_type": "target_retry",
                    "message": "Retrying Demo Group 03 after a slow page response",
                    "created_at": wall_clock(now - timedelta(seconds=35)),
                },
                {
                    "id": 1105,
                    "level": "info",
                    "event_type": "progress",
                    "message": "[result] MESSAGE SENT SUCCESSFULLY | target=Demo Group 03 | total=15.1s",
                    "created_at": wall_clock(now - timedelta(seconds=20)),
                },
            ],
            "runs": {
                "active": True,
                "run_id": 42,
                "campaign_name": "Weekend Home Essentials",
                "status": "running",
                "phase": "sending",
                "total": 180,
                "processed": 72,
                "sent": 68,
                "failed": 2,
                "skipped": 2,
                "remaining": 108,
                "preview": 24,
            },
        },
        "/analytics": {
            "total_posts": 1240,
            "total_groups_reached": 1240,
            "campaigns_run": 14,
            "recent": [],
        },
        "/products": products,
        "/targets": targets,
        "/campaigns": campaigns,
        "/schedules": schedules,
        "/clients": clients,
        "/feedback": feedback,
        "/logs": logs,
    }


def install_routes(page: Any, fixtures: dict[str, Any]) -> None:
    def handler(route: Any) -> None:
        path = urlparse(route.request.url).path
        if path in fixtures:
            route.fulfill(
                status=200,
                content_type="application/json",
                body=json.dumps(fixtures[path]),
            )
            return
        route.continue_()

    page.route("**/*", handler)


def capture(
    browser: Any,
    base_url: str,
    out_dir: Path,
    *,
    name: str,
    width: int,
    height: int,
    theme: str,
    scale: int = 1,
    mobile: bool = False,
) -> None:
    context = browser.new_context(
        viewport={"width": width, "height": height},
        device_scale_factor=scale,
        is_mobile=mobile,
        has_touch=mobile,
        service_workers="block",
    )
    context.add_init_script(
        f"""
        try {{
          localStorage.setItem('theme', {json.dumps(theme)});
          localStorage.setItem('active_workspace_id', '1');
          localStorage.setItem('active_account_id', '1');
        }} catch (e) {{}}
        """
    )
    page = context.new_page()
    install_routes(page, build_fixtures())
    page.goto(base_url.rstrip("/") + "/#overview", wait_until="domcontentloaded")
    page.wait_for_selector("text=Weekend Home Essentials", timeout=20_000)
    page.wait_for_selector("text=Upcoming schedule", timeout=20_000)
    page.wait_for_timeout(800)
    target = out_dir / name
    page.screenshot(path=str(target), full_page=False)
    print(f"Captured {target} ({width}x{height}, theme={theme})")
    context.close()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", default="http://127.0.0.1:4173")
    parser.add_argument("--out", default="site/screenshots")
    args = parser.parse_args()

    out_dir = Path(args.out).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        try:
            capture(browser, args.base_url, out_dir, name="overview-dark.png", width=1440, height=1180, theme="midnight")
            capture(browser, args.base_url, out_dir, name="overview-light.png", width=1440, height=1180, theme="dawn")
            capture(
                browser,
                args.base_url,
                out_dir,
                name="overview-mobile.png",
                width=430,
                height=932,
                theme="midnight",
                scale=2,
                mobile=True,
            )
        finally:
            browser.close()


if __name__ == "__main__":
    main()
