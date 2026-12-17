"""Generate the Marketing Bot PWA icons (Pillow, no runtime dependency).

Usage:
    backend/venv/Scripts/python.exe scripts/generate_pwa_icons.py
"""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "frontend" / "public" / "icons"
OUT.mkdir(parents=True, exist_ok=True)


def lerp(a: tuple[int, int, int], b: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def draw_icon(size: int, *, rounded: bool = True) -> Image.Image:
    scale = 4
    s = size * scale
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))

    # Diagonal gradient from the accent violet to deep indigo.
    top = (139, 92, 246)
    bottom = (42, 16, 104)
    grad = Image.new("RGB", (s, s))
    px = grad.load()
    for y in range(s):
        for x in range(s):
            t = max(0.0, min(1.0, (x * 0.35 + y * 0.65) / s))
            px[x, y] = lerp(top, bottom, t)
    img.paste(grad, (0, 0))

    # Soft cyan / violet glows.
    glow = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse(
        [s * 0.48, -s * 0.18, s * 1.15, s * 0.52],
        fill=(34, 211, 238, 85),
    )
    gd.ellipse(
        [-s * 0.25, s * 0.55, s * 0.55, s * 1.22],
        fill=(167, 139, 250, 80),
    )
    glow = glow.filter(ImageFilter.GaussianBlur(s * 0.13))
    img = Image.alpha_composite(img, glow)

    # Megaphone mark, scaled into the safe area for maskable icons.
    layer = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    k = s / 512.0
    m = 1.0 if rounded else 0.84  # keep maskable artwork inside the safe zone
    off = (s - s * m) / 2

    def p(x: float, y: float) -> tuple[float, float]:
        return (off + x * k * m, off + y * k * m)

    white = (250, 248, 255, 255)
    cyan = (103, 232, 249, 255)
    violet = (49, 24, 112, 255)

    # Back cap + horn cone.
    d.rounded_rectangle([p(118, 222), p(158, 314)], radius=14 * k * m, fill=white)
    horn = [p(156, 206), p(326, 128), p(326, 386), p(156, 318)]
    d.polygon(horn, fill=white)
    # Mouth rim.
    d.rounded_rectangle([p(310, 126), p(346, 388)], radius=16 * k * m, fill=white)
    # Inner accent + handle cutouts keep the mark readable at 32px.
    d.polygon([p(184, 232), p(292, 182), p(292, 342), p(184, 290)], fill=violet)
    d.rounded_rectangle([p(202, 310), p(250, 402)], radius=16 * k * m, fill=white)
    d.rounded_rectangle([p(214, 318), p(238, 382)], radius=8 * k * m, fill=(124, 58, 237, 255))

    # Broadcast arcs.
    arc_w = max(1, int(17 * k * m))
    for radius in (52, 88):
        box = [
            off + (334 - radius) * k * m,
            off + (256 - radius * 1.18) * k * m,
            off + (334 + radius) * k * m,
            off + (256 + radius * 1.18) * k * m,
        ]
        d.arc(box, start=-44, end=44, fill=cyan, width=arc_w)
    for radius in (52, 88):
        box = [
            off + (106 - radius) * k * m,
            off + (256 - radius * 1.18) * k * m,
            off + (106 + radius) * k * m,
            off + (256 + radius * 1.18) * k * m,
        ]
        d.arc(box, start=136, end=224, fill=(216, 180, 254, 235), width=max(1, int(arc_w * 0.8)))

    img = Image.alpha_composite(img, layer)

    if rounded:
        mask = Image.new("L", (s, s), 0)
        md = ImageDraw.Draw(mask)
        md.rounded_rectangle([0, 0, s - 1, s - 1], radius=int(104 * k), fill=255)
        img.putalpha(mask)

    return img.resize((size, size), Image.Resampling.LANCZOS)


def main() -> None:
    icon_512 = draw_icon(512, rounded=True)
    icon_512.save(OUT / "icon-512.png", optimize=True)

    icon_192 = draw_icon(192, rounded=True)
    icon_192.save(OUT / "icon-192.png", optimize=True)

    maskable = draw_icon(512, rounded=False)
    maskable.save(OUT / "icon-maskable-512.png", optimize=True)

    # iOS applies its own rounded mask and expects an opaque square.
    apple = draw_icon(180, rounded=False)
    apple.save(OUT / "apple-touch-icon.png", optimize=True)

    favicon = draw_icon(64, rounded=True)
    favicon.save(OUT / "favicon-64.png", optimize=True)

    # Multi-size favicon.ico for browsers and the desktop shortcut.
    ico = draw_icon(256, rounded=True)
    ico.save(OUT / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])

    print(f"Wrote icons to {OUT}")


if __name__ == "__main__":
    main()
