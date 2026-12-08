"""Offline DEMO adapter used when an account has no real credentials."""

from __future__ import annotations

import uuid
from typing import Any, Dict, Optional

from .base import PlatformAdapter, PlatformCapabilities, PostResult


class MockAdapter(PlatformAdapter):
    """Simulates a successful post; never performs network I/O."""

    def __init__(self, account: Dict[str, Any], capabilities: PlatformCapabilities):
        super().__init__(account)
        self.capabilities = capabilities

    def publish(
        self,
        product: Dict[str, Any],
        target: Optional[Dict[str, Any]] = None,
        *,
        text: str = "",
        media_path: Optional[str] = None,
        dry_run: bool = False,
    ) -> PostResult:
        error = self.validate(product, target)
        if error:
            return PostResult(False, self.platform, (target or {}).get("name") or "account", error, simulated=True)
        name = (target or {}).get("name") or self.account.get("label") or self.platform
        caption = text or product.get("description") or product.get("name") or ""
        return PostResult(
            ok=True,
            platform=self.platform,
            target=name,
            message=f"[DEMO] simulated {self.capabilities.label} post ({len(caption)} chars)",
            external_id=f"mock_{uuid.uuid4().hex[:12]}",
            simulated=True,
            meta={"dry_run": bool(dry_run), "has_media": bool(media_path or product.get("media_url"))},
        )


def x_credit_estimate(text: str, has_link: bool) -> int:
    """Rough X API credit estimate; link-heavy posts cost far more."""
    base = 1
    if has_link:
        base = 13
    return max(base, max(1, len(text or "") // 280))
