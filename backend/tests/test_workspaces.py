"""Offline checks for multi-workspace / multi-account isolation.

Runs against a throwaway database selected through DB_PATH. It never touches
data/marketing.db and never launches WhatsApp, Playwright, Chrome or the
scheduler.

    cd backend
    .\\venv\\Scripts\\python.exe tests\\test_workspaces.py
"""

from __future__ import annotations

import os
import shutil
import sys
import tempfile
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND))

TEMP_DIR = Path(tempfile.mkdtemp(prefix="marketing_workspaces_"))
os.environ["DB_PATH"] = str(TEMP_DIR / "test.db")
os.environ["DATA_DIR"] = str(TEMP_DIR / "data")
os.environ["UPLOAD_DIR"] = str(TEMP_DIR / "uploads")
os.environ["WHATSAPP_SESSION_DIR"] = str(TEMP_DIR / "session")
os.environ["DISABLE_SCHEDULER"] = "1"

from fastapi import HTTPException  # noqa: E402

import db_logic  # noqa: E402
import scope as app_scope  # noqa: E402
from models import (  # noqa: E402
    AccountBase,
    AccountUpdate,
    CampaignInput,
    CloneRequest,
    GroupInput,
    ProductInput,
    WorkspaceBase,
)

db_logic.init_db()
import main  # noqa: E402
from bot import campaign_runner as runner  # noqa: E402
from platforms import get_adapter  # noqa: E402


def check(condition, message: str) -> None:
    if not condition:
        raise AssertionError(message)


def expect_http(status: int, fn, message: str) -> None:
    try:
        fn()
    except HTTPException as exc:
        check(exc.status_code == status, f"{message}: expected {status}, got {exc.status_code}")
        return
    raise AssertionError(f"{message}: expected HTTP {status}, no exception raised")


def main_test() -> None:
    default = app_scope.resolve_scope()
    check(default.account_id == 1, "the default account should be #1")
    check(default.workspace_id == 1, "the default workspace should be #1")

    # ── workspace / account registry ────────────────────────────────────
    with app_scope.use_scope(default):
        workspace = main.create_workspace(WorkspaceBase(name="Second workspace"))
        check(workspace["id"] != 1, "a new workspace should get a fresh id")
        ig = main.create_account(
            workspace["id"],
            AccountBase(platform="instagram", label="IG demo", auth_mode="mock", is_demo=True),
        )
        li = main.create_account(
            workspace["id"],
            AccountBase(platform="linkedin", label="LI demo", auth_mode="mock", is_demo=True),
        )
    ig_scope = app_scope.resolve_scope(account_id=ig["id"])
    li_scope = app_scope.resolve_scope(account_id=li["id"])
    check(ig_scope.workspace_id == workspace["id"], "new account should belong to its workspace")

    # A workspace/account mismatch must look like a missing scope.
    try:
        app_scope.resolve_scope(workspace_id=workspace["id"], account_id=default.account_id)
    except app_scope.ScopeNotFound:
        pass
    else:
        raise AssertionError("mismatched workspace/account pair should raise ScopeNotFound")

    # ── products are isolated per account ───────────────────────────────
    with app_scope.use_scope(default):
        product_a = main.create_product(
            ProductInput(name="A product", link="https://example.com/a", platform="whatsapp")
        )
    with app_scope.use_scope(ig_scope):
        product_b = main.create_product(
            ProductInput(name="B product", link="https://example.com/b", platform="instagram")
        )
        visible = {row["id"] for row in main.list_products()}
        check(product_b["id"] in visible, "account B should see its own product")
        check(product_a["id"] not in visible, "account B must not see account A's product")
        expect_http(
            404,
            lambda: main.update_product(product_a["id"], ProductInput(name="hijack")),
            "cross-account product update",
        )
        expect_http(
            404,
            lambda: main.delete_product(product_a["id"]),
            "cross-account product delete",
        )

    # Legacy rows without scope columns still belong to the default account.
    conn = db_logic.get_conn()
    conn.execute(
        "INSERT INTO products (name, link, category, platform) VALUES ('Legacy', 'https://example.com/legacy', 'whatsapp', 'whatsapp')"
    )
    conn.commit()
    conn.close()
    with app_scope.use_scope(default):
        legacy_visible = {row["name"] for row in main.list_products()}
    with app_scope.use_scope(ig_scope):
        legacy_hidden = {row["name"] for row in main.list_products()}
    check("Legacy" in legacy_visible, "NULL-scope rows should stay visible to the default account")
    check("Legacy" not in legacy_hidden, "NULL-scope rows must not leak into another account")

    # ── groups / caps are isolated ──────────────────────────────────────
    with app_scope.use_scope(default):
        group_a = main.create_group(GroupInput(name="A group", n=3))
    with app_scope.use_scope(ig_scope):
        group_b = main.create_group(GroupInput(name="B group", n=7))
        group_ids = {row["id"] for row in main.list_groups()}
        check(group_b["id"] in group_ids, "account B should see its own group")
        check(group_a["id"] not in group_ids, "account B must not see account A's group")
        expect_http(
            404,
            lambda: main.update_group(group_a["id"], GroupInput(name="hijack", n=99)),
            "cross-account group update",
        )
    rows = db_logic.query("SELECT id, n FROM groups WHERE id IN (?, ?) ORDER BY id", (group_a["id"], group_b["id"]))
    caps = {row["id"]: row["n"] for row in rows}
    check(caps[group_a["id"]] == 3 and caps[group_b["id"]] == 7, "group caps must stay per account")

    # ── cursors / runtime meta are namespaced ───────────────────────────
    with app_scope.use_scope(default):
        runner._meta_set("workspace_test_cursor", 3)
    with app_scope.use_scope(ig_scope):
        runner._meta_set("workspace_test_cursor", 9)
    with app_scope.use_scope(default):
        check(runner._meta_get("workspace_test_cursor") == 3, "default account cursor changed")
    with app_scope.use_scope(ig_scope):
        check(runner._meta_get("workspace_test_cursor") == 9, "second account cursor changed")

    # ── two accounts can claim campaigns at the same time ───────────────
    with app_scope.use_scope(default):
        campaign_a = main.create_campaign(
            CampaignInput(
                name="A campaign",
                campaign_type="myGroupLink",
                my_group_link="https://chat.whatsapp.com/aaaaaa",
            )
        )
        campaign_a2 = main.create_campaign(
            CampaignInput(
                name="A campaign 2",
                campaign_type="myGroupLink",
                my_group_link="https://chat.whatsapp.com/bbbbbb",
            )
        )
    with app_scope.use_scope(ig_scope):
        campaign_b = main.create_campaign(
            CampaignInput(
                name="B campaign",
                campaign_type="myGroupLink",
                my_group_link="https://chat.whatsapp.com/cccccc",
            )
        )
    check(
        runner.try_claim_campaign(campaign_a["id"], account_id=default.account_id),
        "default account should claim its campaign",
    )
    check(
        runner.try_claim_campaign(campaign_b["id"], account_id=ig["id"]),
        "a second account should claim its campaign concurrently",
    )
    check(
        not runner.try_claim_campaign(campaign_a2["id"], account_id=default.account_id),
        "a busy account must not claim a second campaign",
    )
    check(
        not runner.try_claim_campaign(campaign_b["id"], account_id=default.account_id),
        "an account must not claim another account's campaign",
    )

    # ── clone creates independent editable rows ─────────────────────────
    clone = main.clone_from_account(
        li["id"],
        CloneRequest(
            source_account_id=ig["id"],
            include_products=True,
            include_campaigns=False,
            include_groups=False,
            include_clients=False,
        ),
    )
    check(clone["products"] == 1, f"expected 1 cloned product, got {clone['products']}")
    with app_scope.use_scope(li_scope):
        cloned = main.list_products()
        check(len(cloned) == 1, "target account should have exactly one cloned product")
        check(cloned[0]["name"] == "B product", "clone should copy the source product")
        main.update_product(
            cloned[0]["id"],
            ProductInput(name="B product edited", link="https://example.com/b2", platform="linkedin"),
        )
    with app_scope.use_scope(ig_scope):
        source = next(row for row in main.list_products() if row["id"] == product_b["id"])
        check(source["name"] == "B product", "editing the clone must not change the source")

    # ── DEMO -> OAuth keeps products and history ────────────────────────
    with app_scope.use_scope(ig_scope):
        before = {row["id"] for row in main.list_products()}
        updated = main.update_account(
            ig["id"], AccountUpdate(auth_mode="oauth", credentials_ref="meta:demo-token")
        )
        after = {row["id"] for row in main.list_products()}
        check(updated["auth_mode"] == "oauth", "account should switch to OAuth")
        check(updated["is_demo"] is False, "OAuth with credentials should leave DEMO mode")
        check(before == after, "switching auth mode must preserve products")

    # ── mock adapter works offline for non-WhatsApp platforms ───────────
    account_row = db_logic.query("SELECT * FROM accounts WHERE id = ?", (li["id"],))[0]
    adapter = get_adapter(dict(account_row))
    check(adapter.is_mock is True, "DEMO account should use the mock adapter")
    result = adapter.publish(
        {"name": "Demo product", "description": "Offline post", "media_url": None, "link": None},
        {"name": "LI profile"},
    )
    check(result.ok is True and result.simulated is True, "mock adapter should simulate a successful post")
    wa_demo = get_adapter({"platform": "whatsapp", "auth_mode": "mock", "label": "WA demo"})
    check(wa_demo.is_mock is True, "a WhatsApp DEMO account should also use the offline adapter")

    # ── saved templates clone into another account ──────────────────────
    with app_scope.use_scope(ig_scope):
        template = main.create_workspace_template(
            {
                "kind": "product",
                "name": "IG starter products",
                "source_account_id": ig["id"],
            }
        )
        check(template["row_count"] >= 1, "template should snapshot at least one product")
    with app_scope.use_scope(li_scope):
        cloned_template = main.clone_workspace_template(template["id"], {"account_id": li["id"]})
        check(cloned_template["created"] == template["row_count"], "template clone should create every row")
        names = {row["name"] for row in main.list_products()}
        check("B product" in names, "template clone should copy product rows")

    print("All workspace/account isolation tests passed.")


if __name__ == "__main__":
    try:
        main_test()
    finally:
        shutil.rmtree(TEMP_DIR, ignore_errors=True)
