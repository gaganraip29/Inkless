"""Generates the Android launcher icons and splash screens from the Mera Hisaab icon design.
Run:  python scripts/android_icons.py   (needs Pillow)
Same artwork as public/icon.svg: a green tile, a cream diary with a gold spine, and a red microphone.
"""
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, "android", "app", "src", "main", "res")
GREEN, CREAM, GOLD, RED = "#0f5132", "#f6f3ea", "#e0a526", "#c0392b"


def art(size, scale=1.0, tile=True, round_tile=False):
    """The diary + mic artwork on a 512-unit canvas, scaled to `size` px."""
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    k = size / 512
    if tile:
        if round_tile:
            d.ellipse([0, 0, size - 1, size - 1], fill=GREEN)
        else:
            d.rounded_rectangle([0, 0, size - 1, size - 1], radius=int(112 * k), fill=GREEN)
    off = size * (1 - scale) / 2
    f = lambda v: off + v * k * scale
    w = max(2, int(14 * k * scale))
    d.rounded_rectangle([f(120), f(96), f(392), f(416)], radius=int(28 * k * scale), fill=CREAM)
    d.rounded_rectangle([f(120), f(96), f(156), f(416)], radius=int(10 * k * scale), fill=GOLD)
    d.line([f(190), f(170), f(340), f(170)], fill=GREEN, width=w)
    d.line([f(190), f(220), f(320), f(220)], fill=GREEN, width=w)
    d.rounded_rectangle([f(226), f(250), f(296), f(360)], radius=int(35 * k * scale), fill=RED)
    d.arc([f(206), f(265), f(316), f(375)], 0, 180, fill=RED, width=w)
    d.line([f(261), f(375), f(261), f(395)], fill=RED, width=w)
    return im


DENS = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}

for name, m in DENS.items():
    folder = os.path.join(RES, f"mipmap-{name}")
    os.makedirs(folder, exist_ok=True)
    art(int(48 * m), scale=0.86).save(os.path.join(folder, "ic_launcher.png"))
    art(int(48 * m), scale=0.80, round_tile=True).save(os.path.join(folder, "ic_launcher_round.png"))
    # Adaptive icon foreground: 108 dp canvas, artwork inside the 66 dp safe zone, no tile (background colour).
    art(int(108 * m), scale=0.58, tile=False).save(os.path.join(folder, "ic_launcher_foreground.png"))

with open(os.path.join(RES, "values", "ic_launcher_background.xml"), "w", encoding="utf-8") as fh:
    fh.write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0F5132</color>\n</resources>\n')

# Splash screens: the icon centred on the app's cream background.
SPLASH = {"mdpi": (320, 480), "hdpi": (480, 800), "xhdpi": (720, 1280), "xxhdpi": (960, 1600), "xxxhdpi": (1280, 1920)}
for name, (w, h) in SPLASH.items():
    for orient, (W, H) in (("port", (w, h)), ("land", (h, w))):
        im = Image.new("RGB", (W, H), CREAM)
        s = int(min(W, H) * 0.36)
        icon = art(s)
        im.paste(icon, ((W - s) // 2, (H - s) // 2), icon)
        im.save(os.path.join(RES, f"drawable-{orient}-{name}", "splash.png"))
base = Image.new("RGB", (480, 800), CREAM)
icon = art(172)
base.paste(icon, ((480 - 172) // 2, (800 - 172) // 2), icon)
base.save(os.path.join(RES, "drawable", "splash.png"))

# Play Store listing icon (512 x 512, no transparency at the corners is fine: the store masks it).
store = os.path.join(ROOT, "android", "store")
os.makedirs(store, exist_ok=True)
full = Image.new("RGB", (512, 512), GREEN)
icon = art(512, scale=0.92, tile=False)
full.paste(icon, (0, 0), icon)
full.save(os.path.join(store, "play-icon-512.png"))
print("icons and splash screens written")
