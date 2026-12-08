"""WhatsApp adapter: thin wrapper around the existing bot/poster path."""

from __future__ import annotations

from typing import Any, Dict, Optional

from .base import PlatformAdapter, PlatformCapabilities, PostResult


class WhatsAppAdapter(PlatformAdapter):
    def __init__(self, account: Dict[str, Any]):
        super().__init__(account)
        self.capabilities = WHATSAPP_CAPABILITIES

    def publish(
        self,
        product: Dict[str, Any],
        target: Optional[Dict[str, Any]] = None,
        *,
        text: str = "",
        media_path: Optional[str] = None,
        dry_run: bool = False,
    ) -> PostResult:
        # The campaign runner keeps using the battle-tested poster directly;
        # this adapter exists so platform code has one uniform entry point and
        # can report capabilities without importing Playwright.
        error = self.validate(product, target)
        if error:
            return PostResult(False, "whatsapp", (target or {}).get("name") or "group", error)
        return PostResult(
            ok=False,
            platform="whatsapp",
            target=(target or {}).get("name") or "group",
            message="Use the WhatsApp campaign runner for real posting",
            simulated=bool(dry_run),
        )


WHATSAPP_CAPABILITIES = PlatformCapabilities(
    platform="whatsapp",
    label="WhatsApp",
    badge="WA",
    auth_modes=["qr", "mock"],
    supports_media=True,
    supports_links=True,
    supports_text=True,
    requires_target=True,
    max_caption_chars=None,
    notes="Runs in a dedicated Playwright profile per account.",
)
