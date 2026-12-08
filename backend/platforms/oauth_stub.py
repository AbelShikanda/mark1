"""Placeholder OAuth adapter for platforms whose network client ships later."""

from __future__ import annotations

from typing import Any, Dict, Optional

from .base import PlatformAdapter, PlatformCapabilities, PostResult


class OAuthStubAdapter(PlatformAdapter):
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
            return PostResult(False, self.platform, (target or {}).get("name") or "account", error)
        if str(self.account.get("auth_mode") or "mock").lower() == "mock":
            from .mock import MockAdapter

            return MockAdapter(self.account, self.capabilities).publish(
                product, target, text=text, media_path=media_path, dry_run=dry_run
            )
        return PostResult(
            ok=False,
            platform=self.platform,
            target=(target or {}).get("name") or "account",
            message=(
                f"{self.capabilities.label} OAuth publishing is not enabled in this build; "
                "use a DEMO account to exercise the flow offline."
            ),
        )
