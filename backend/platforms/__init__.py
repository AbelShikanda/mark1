"""Platform adapter registry.

The order here is intentional: WhatsApp wraps the existing automation, Meta
(Instagram + Facebook) comes next, then LinkedIn, then X.
"""

from __future__ import annotations

from typing import Any, Dict, List

from .base import PlatformAdapter, PlatformCapabilities, PostResult
from .meta import meta_adapter
from .mock import MockAdapter, x_credit_estimate
from .oauth_stub import OAuthStubAdapter
from .whatsapp import WHATSAPP_CAPABILITIES, WhatsAppAdapter

CAPABILITIES: Dict[str, PlatformCapabilities] = {
    "whatsapp": WHATSAPP_CAPABILITIES,
    "instagram": PlatformCapabilities(
        platform="instagram",
        label="Instagram",
        badge="IG",
        auth_modes=["mock", "oauth"],
        supports_media=True,
        supports_links=False,
        supports_text=True,
        requires_target=False,
        max_caption_chars=2200,
        notes="Business account container publish; links live in the caption.",
    ),
    "facebook": PlatformCapabilities(
        platform="facebook",
        label="Facebook",
        badge="FB",
        auth_modes=["mock", "oauth"],
        supports_media=True,
        supports_links=True,
        supports_text=True,
        requires_target=True,
        max_caption_chars=63206,
        notes="Page feed/photo publishing via the Meta Graph API.",
    ),
    "linkedin": PlatformCapabilities(
        platform="linkedin",
        label="LinkedIn",
        badge="IN",
        auth_modes=["mock", "oauth"],
        supports_media=True,
        supports_links=True,
        supports_text=True,
        requires_target=False,
        max_caption_chars=3000,
        notes="Self-serve member posts; company pages need partner approval.",
    ),
    "x": PlatformCapabilities(
        platform="x",
        label="X",
        badge="X",
        auth_modes=["mock", "oauth"],
        supports_media=True,
        supports_links=True,
        supports_text=True,
        requires_target=False,
        max_caption_chars=280,
        notes="Link-heavy posts are billed at roughly 13x a plain post.",
    ),
}

PLATFORM_ORDER = ("whatsapp", "instagram", "facebook", "linkedin", "x")


def get_capabilities(platform: str) -> PlatformCapabilities:
    return CAPABILITIES.get(str(platform or "").lower(), CAPABILITIES["whatsapp"])


def platform_catalog() -> List[Dict[str, Any]]:
    return [CAPABILITIES[name].as_dict() for name in PLATFORM_ORDER]


def get_adapter(account: Dict[str, Any]) -> PlatformAdapter:
    platform = str(account.get("platform") or "whatsapp").lower()
    caps = get_capabilities(platform)
    # Any credential-less account runs through the offline mock adapter,
    # including WhatsApp DEMO accounts. Real WhatsApp accounts use auth_mode
    # "qr" and keep the Playwright runner.
    if str(account.get("auth_mode") or "mock").lower() == "mock":
        return MockAdapter(account, caps)
    if platform == "whatsapp":
        return WhatsAppAdapter(account)
    if platform in ("instagram", "facebook"):
        return meta_adapter(account, caps)
    return OAuthStubAdapter(account, caps)


__all__ = [
    "CAPABILITIES",
    "PLATFORM_ORDER",
    "PlatformAdapter",
    "PlatformCapabilities",
    "PostResult",
    "get_adapter",
    "get_capabilities",
    "platform_catalog",
    "x_credit_estimate",
]
