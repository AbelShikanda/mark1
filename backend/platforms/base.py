"""Common platform adapter interface.

Every social platform is represented by one adapter. The campaign runner asks
the registry for an adapter based on the account's platform and only relies on
this small surface, so adding a platform never changes product/campaign logic.

Credential-less accounts use the mock adapter (auth_mode == "mock"); its posts
are clearly simulated and never touch the network.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional


@dataclass(frozen=True)
class PlatformCapabilities:
    platform: str
    label: str
    badge: str
    auth_modes: List[str]
    supports_media: bool = True
    supports_links: bool = True
    supports_text: bool = True
    requires_target: bool = False
    max_caption_chars: Optional[int] = None
    notes: str = ""

    def as_dict(self) -> Dict[str, Any]:
        return {
            "platform": self.platform,
            "label": self.label,
            "badge": self.badge,
            "auth_modes": list(self.auth_modes),
            "supports_media": self.supports_media,
            "supports_links": self.supports_links,
            "supports_text": self.supports_text,
            "requires_target": self.requires_target,
            "max_caption_chars": self.max_caption_chars,
            "notes": self.notes,
        }


@dataclass
class PostResult:
    ok: bool
    platform: str
    target: str
    message: str = ""
    external_id: Optional[str] = None
    simulated: bool = False
    meta: Dict[str, Any] = field(default_factory=dict)


class PlatformAdapter:
    """Base class; subclasses implement ``publish``."""

    capabilities: PlatformCapabilities

    def __init__(self, account: Dict[str, Any]):
        self.account = account or {}

    @property
    def platform(self) -> str:
        return self.capabilities.platform

    @property
    def is_mock(self) -> bool:
        return str(self.account.get("auth_mode") or "mock").lower() == "mock"

    def validate(self, product: Dict[str, Any], target: Optional[Dict[str, Any]] = None) -> Optional[str]:
        """Return an error string when this payload cannot be published."""
        if self.capabilities.requires_target and not target:
            return f"{self.capabilities.label} posts need a target"
        if not self.capabilities.supports_media and product.get("media_url"):
            return f"{self.capabilities.label} does not support media"
        if not self.capabilities.supports_links and product.get("link"):
            return f"{self.capabilities.label} does not support links"
        text = product.get("description") or ""
        if self.capabilities.max_caption_chars and len(text) > self.capabilities.max_caption_chars:
            return (
                f"caption is {len(text)} chars; {self.capabilities.label} allows "
                f"{self.capabilities.max_caption_chars}"
            )
        return None

    def publish(
        self,
        product: Dict[str, Any],
        target: Optional[Dict[str, Any]] = None,
        *,
        text: str = "",
        media_path: Optional[str] = None,
        dry_run: bool = False,
    ) -> PostResult:
        raise NotImplementedError
