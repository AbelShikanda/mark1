"""Meta (Instagram + Facebook) adapter with a mock-first publish path.

Real Graph API calls live behind ``auth_mode == "oauth"``. Until credentials are
configured the registry gives these platforms the mock adapter, so products,
campaigns and history can be exercised offline. Swapping DEMO -> OAuth only
changes the account's auth_mode/credentials_ref; rows stay untouched.
"""

from __future__ import annotations

from typing import Any, Dict, Optional

from .base import PlatformAdapter, PlatformCapabilities, PostResult


class MetaGraphAdapter(PlatformAdapter):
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
        # The network client is deliberately not bundled in this change: the
        # adapter seam, target picker and analytics are already platform-ready.
        # OAuth accounts without a configured Graph client fail safely instead
        # of silently posting to the wrong identity.
        credentials = str(self.account.get("credentials_ref") or "").strip()
        if not credentials:
            return PostResult(
                False,
                self.platform,
                (target or {}).get("name") or "account",
                f"{self.capabilities.label} OAuth account has no credentials configured",
            )
        return PostResult(
            ok=False,
            platform=self.platform,
            target=(target or {}).get("name") or "account",
            message=(
                f"{self.capabilities.label} Graph publishing is not enabled in this build; "
                "switch the account to DEMO to exercise the flow offline."
            ),
            simulated=False,
        )


def meta_adapter(account: Dict[str, Any], capabilities: PlatformCapabilities) -> PlatformAdapter:
    if str(account.get("auth_mode") or "mock").lower() == "mock":
        from .mock import MockAdapter

        return MockAdapter(account, capabilities)
    return MetaGraphAdapter(account, capabilities)
