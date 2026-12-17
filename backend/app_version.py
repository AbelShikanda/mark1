"""Single source of truth for the application version.

Semantic Release updates ``backend/VERSION`` (see scripts/sync-version.mjs),
and the API reads it here so the dashboard, PWA and update checks agree.
"""

from pathlib import Path

_FALLBACK = "1.0.0"


def _read_version() -> str:
    try:
        value = Path(__file__).with_name("VERSION").read_text(encoding="utf-8").strip()
        return value or _FALLBACK
    except OSError:
        return _FALLBACK


APP_VERSION = _read_version()
