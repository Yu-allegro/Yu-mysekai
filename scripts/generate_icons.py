# -*- coding: utf-8 -*-
"""Generate Windows (.ico/.png), Web (app-icon.png), and Android Adaptive Icon & Splash PNGs
from a 1024x1024 white-background chibi illustration.
"""
import argparse
from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
APP_DIR = ROOT / "app"
RES_DIR = APP_DIR / "android" / "app" / "src" / "main" / "res"

MIPMAP_SIZES = {
    "mdpi": (48, 108),
    "hdpi": (72, 162),
    "xhdpi": (96, 216),
    "xxhdpi": (144, 324),
    "xxxhdpi": (192, 432),
}


def cutout_white_bg(src_img: Image.Image) -> Image.Image:
    """Flood-fill remove exterior white background while preserving enclosed white regions."""
    rgba = src_img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    visited = [[False] * w for _ in range(h)]
    is_bg = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()

    def is_white(x: int, y: int, thr: int = 236) -> bool:
        r, g, b, _ = px[x, y]
        return r >= thr and g >= thr and b >= thr

    for sx, sy in ((0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)):
        if is_white(sx, sy):
            visited[sy][sx] = True
            is_bg[sy][sx] = True
            q.append((sx, sy))

    while q:
        x, y = q.popleft()
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                visited[ny][nx] = True
                if is_white(nx, ny):
                    is_bg[ny][nx] = True
                    q.append((nx, ny))

    # Clear exterior background & de-halo 1px border
    for y in range(h):
        for x in range(w):
            if is_bg[y][x]:
                px[x, y] = (255, 255, 255, 0)
                continue
            touches_bg = False
            for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if 0 <= nx < w and 0 <= ny < h and is_bg[ny][nx]:
                    touches_bg = True
                    break
            if touches_bg:
                r, g, b, a = px[x, y]
                lo = min(r, g, b)
                if lo > 165:
                    alpha = max(0, min(255, int((236 - lo) / 71 * 255)))
                    px[x, y] = (int(r * 0.72), int(g * 0.65), int(b * 0.60), alpha)

    bbox = rgba.getbbox()
    return rgba.crop(bbox) if bbox else rgba


def make_gradient_bg(size: int) -> Image.Image:
    """Create a warm pastel lemon-cream gradient square matching Kagamine Len."""
    bg = Image.new("RGBA", (size, size))
    px = bg.load()
    c1 = (255, 253, 240)  # #FFFDF0
    c2 = (255, 233, 127)  # #FFE97F
    denom = max(1, (size - 1) * 2)
    for y in range(size):
        for x in range(size):
            t = (x + y) / denom
            r = int(c1[0] + (c2[0] - c1[0]) * t)
            g = int(c1[1] + (c2[1] - c1[1]) * t)
            b = int(c1[2] + (c2[2] - c1[2]) * t)
            px[x, y] = (r, g, b, 255)
    return bg


def fit_centered(fg: Image.Image, canvas_size: int, box_ratio: float) -> Image.Image:
    """Scale cutout proportionally inside box_ratio * canvas_size and center visually."""
    target = int(canvas_size * box_ratio)
    scale = min(target / fg.width, target / fg.height)
    nw = max(1, int(round(fg.width * scale)))
    nh = max(1, int(round(fg.height * scale)))
    resized = fg.resize((nw, nh), Image.Resampling.LANCZOS)
    layer = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
    ox = (canvas_size - nw) // 2
    oy = (canvas_size - nh) // 2
    layer.paste(resized, (ox, oy), resized)
    return layer


def add_soft_shadow(fg_layer: Image.Image, offset_y: int = 12, blur: int = 18) -> Image.Image:
    alpha = fg_layer.getchannel("A")
    shadow = Image.new("RGBA", fg_layer.size, (125, 84, 18, 0))
    shadow.putalpha(alpha.point(lambda a: int(a * 0.22)))
    shadow = shadow.filter(ImageFilter.GaussianBlur(blur))
    shifted = Image.new("RGBA", fg_layer.size, (0, 0, 0, 0))
    shifted.paste(shadow, (0, offset_y), shadow)
    return Image.alpha_composite(shifted, fg_layer)


def apply_mask(img: Image.Image, circle: bool = False, radius_ratio: float = 0.22) -> Image.Image:
    size = img.size[0]
    mask = Image.new("L", (size, size), 0)
    draw = ImageDraw.Draw(mask)
    if circle:
        draw.ellipse((0, 0, size - 1, size - 1), fill=255)
    else:
        r = int(size * radius_ratio)
        draw.rounded_rectangle((0, 0, size - 1, size - 1), radius=r, fill=255)
    out = img.copy()
    out.putalpha(mask)
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True, help="Path to 1024x1024 upscaled chibi image")
    args = ap.parse_args()

    src_path = Path(args.src)
    if not src_path.is_file():
        raise FileNotFoundError(src_path)

    cutout = cutout_white_bg(Image.open(src_path))

    # Master 1024x1024 icon
    size = 1024
    grad = make_gradient_bg(size)
    fg_master = add_soft_shadow(fit_centered(cutout, size, 0.78), offset_y=12, blur=18)
    composed = Image.alpha_composite(grad, fg_master)
    squircle_master = apply_mask(composed, circle=False, radius_ratio=0.22)

    build_dir = APP_DIR / "build"
    build_dir.mkdir(parents=True, exist_ok=True)
    squircle_master.save(build_dir / "icon.png", format="PNG")
    squircle_master.save(
        build_dir / "icon.ico",
        format="ICO",
        sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )

    # Electron BrowserWindow icon + Web app-icon
    electron_dir = APP_DIR / "electron"
    electron_dir.mkdir(parents=True, exist_ok=True)
    squircle_master.resize((256, 256), Image.Resampling.LANCZOS).save(electron_dir / "icon.png", format="PNG")

    public_dir = APP_DIR / "public"
    public_dir.mkdir(parents=True, exist_ok=True)
    squircle_master.resize((192, 192), Image.Resampling.LANCZOS).save(public_dir / "app-icon.png", format="PNG")

    # Android Adaptive Icon background color
    bg_xml = RES_DIR / "values" / "ic_launcher_background.xml"
    bg_xml.write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n'
        "<resources>\n"
        '    <color name="ic_launcher_background">#FFF4B8</color>\n'
        "</resources>\n",
        encoding="utf-8",
    )

    # Android mipmap icons
    circle_master = apply_mask(composed, circle=True)
    # Adaptive foreground must stay inside safe 66/108 (~61%) zone
    fg_adaptive_master = add_soft_shadow(fit_centered(cutout, size, 0.56), offset_y=10, blur=14)

    for density, (leg_sz, fg_sz) in MIPMAP_SIZES.items():
        mdir = RES_DIR / f"mipmap-{density}"
        mdir.mkdir(parents=True, exist_ok=True)
        squircle_master.resize((leg_sz, leg_sz), Image.Resampling.LANCZOS).save(
            mdir / "ic_launcher.png", format="PNG"
        )
        circle_master.resize((leg_sz, leg_sz), Image.Resampling.LANCZOS).save(
            mdir / "ic_launcher_round.png", format="PNG"
        )
        fg_adaptive_master.resize((fg_sz, fg_sz), Image.Resampling.LANCZOS).save(
            mdir / "ic_launcher_foreground.png", format="PNG"
        )

    # Android splash PNGs (preserve exact existing dimensions)
    splash_count = 0
    for sp in RES_DIR.glob("drawable*/splash.png"):
        with Image.open(sp) as old:
            sw, sh = old.size
        canvas = Image.new("RGBA", (sw, sh), (255, 253, 242, 255))
        badge_sz = max(96, int(min(sw, sh) * 0.28))
        badge = squircle_master.resize((badge_sz, badge_sz), Image.Resampling.LANCZOS)
        canvas.paste(badge, ((sw - badge_sz) // 2, (sh - badge_sz) // 2), badge)
        canvas.convert("RGB").save(sp, format="PNG")
        splash_count += 1

    print(
        f"Generated icons: build/icon.png, build/icon.ico, electron/icon.png, "
        f"public/app-icon.png, 5 Android mipmap densities, {splash_count} splash PNGs."
    )


if __name__ == "__main__":
    main()
