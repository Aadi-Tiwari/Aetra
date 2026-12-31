"""Close-up surfaces and skies for the 3D city, from Poly Haven (CC0), plus a drawn branch of leaves.

Every surface is stored as how much lighter or darker it is than its own average, so the page can tint it.
"""

import json
import math
import random
from pathlib import Path
from urllib.request import Request, urlopen

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

Image.MAX_IMAGE_PIXELS = None
ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "backend" / "geo_cache" / "polyhaven"
OUT = ROOT / "web" / "public" / "surfaces"
N = 512
# In the order the shaders count them: file, quarter turns, how strong its contrast is.
LAYERS = (
    ("brick_wall_006", 0, 0.85),
    ("white_planks_clean", 1, 2.6),
    ("concrete_wall_006", 0, 0.55),
    ("clean_asphalt", 0, 2.2),
    ("leafy_grass", 0, 0.95),
    ("grey_roof_01", 0, 0.9),
    ("tarred_gravel", 0, 1.0),
    ("mixed_brick_wall", 0, 0.45),
    ("corrugated_iron_02", 0, 1.1),
    ("white_sandstone_blocks_02", 0, 1.0),
    ("grey_plaster_02", 0, 1.3),
)
SKIES = {"day": "kloofendal_48d_partly_cloudy_puresky", "dusk": "qwantani_moonrise_puresky"}


def fetch(name, pick, path):
    if path.exists():
        return path
    agent = {"User-Agent": "asset-fetch/1.0"}
    with urlopen(Request(f"https://api.polyhaven.com/files/{name}", headers=agent), timeout=60) as r:
        url = pick(json.load(r))["url"]
    path.parent.mkdir(parents=True, exist_ok=True)
    with urlopen(Request(url, headers=agent), timeout=120) as r:
        path.write_bytes(r.read())
    return path


def surfaces():
    strip = Image.new("RGB", (N, N * len(LAYERS)))
    for k, (name, turns, strength) in enumerate(LAYERS):
        path = fetch(name, lambda f: f["Diffuse"]["1k"]["jpg"], CACHE / f"{name}_diff.jpg")
        im = Image.open(path).convert("RGB").resize((N, N), Image.Resampling.LANCZOS)
        a = (np.rot90(np.asarray(im), turns).astype(np.float32) / 255) ** 2.2
        ratio = a / a.mean((0, 1))
        grey = ratio.mean(2, keepdims=True)
        ratio = grey + (ratio - grey) * 0.6
        ratio = 1 + (ratio - 1) * strength
        strip.paste(Image.fromarray((ratio.clip(0, 2) * 127.5).astype(np.uint8)), (0, k * N))
    strip.save(OUT / "detail.webp", quality=88, method=6)


def leaves(size=1024, seed=4):
    """Four branches, each a few hundred small leaves: dark inside, lighter on top."""
    r = random.Random(seed)
    big = Image.new("RGBA", (size * 2, size * 2), (150, 165, 120, 0))
    half = size
    for part in range(4):
        x0, y0 = part % 2 * half, part // 2 * half
        tile = Image.new("RGBA", (half, half), (120, 135, 95, 0))
        d = ImageDraw.Draw(tile)
        for i in range(430):
            depth = i / 430
            a, q = r.random() * 2 * math.pi, math.sqrt(r.random()) * 0.43 * (1 - 0.16 * depth)
            q *= 1 + 0.16 * math.sin(a * 5 + part * 2) + 0.08 * math.sin(a * 11 + part)
            cx, cy = half * (0.5 + q * math.cos(a)), half * (0.5 + q * math.sin(a) * 0.92)
            t, long, wide = r.random() * 2 * math.pi, r.uniform(52, 84), r.uniform(26, 42)
            light = 78 + 120 * depth + r.uniform(-24, 24) - (cy / half - 0.5) * 40
            pts = []
            for s in range(12):
                u = s / 12 * 2 * math.pi
                px, py = math.cos(u) * long * 0.5, math.sin(u) * wide * 0.5 * (1 - 0.35 * math.cos(u))
                pts.append((cx + px * math.cos(t) - py * math.sin(t), cy + px * math.sin(t) + py * math.cos(t)))
            d.polygon(pts, fill=(int(light * 1.0), int(light * 1.04), int(light * 0.86), 255))
        big.paste(tile, (x0, y0))
    small = big.resize((size, size), Image.Resampling.LANCZOS)
    # Leaf colour runs on under the clear parts, so edges do not turn pale from far away.
    a = np.asarray(small).astype(np.float32)
    solid = a[..., :3] * (a[..., 3:] / 255)
    blur = lambda v, k: np.asarray(Image.fromarray(v.clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(k))).astype(np.float32)  # noqa: E731
    under = blur(solid, 14) / np.maximum(blur(a[..., 3], 14)[..., None] / 255, 0.05)
    mix = a[..., 3:] / 255
    a[..., :3] = a[..., :3] * mix + under.clip(0, 255) * (1 - mix)
    Image.fromarray(a.astype(np.uint8)).save(OUT / "leaf.webp", quality=88, method=6, exact=True)


def skies():
    for name, source in SKIES.items():
        path = fetch(source, lambda f: f["tonemapped"], CACHE / f"{source}.jpg")
        im = Image.open(path).convert("RGB")
        w, h = im.size
        # From the horizon to straight up.
        top = im.crop((0, 0, w, h // 2))
        top.resize((8192, 2048), Image.Resampling.LANCZOS).save(OUT / f"sky-{name}.webp", quality=80, method=5)
        top.resize((4096, 1024), Image.Resampling.LANCZOS).save(OUT / f"sky-{name}-small.webp", quality=80, method=5)
        a = np.asarray(top.resize((720, 180), Image.Resampling.BOX))
        for low, high in ((0, 1), (2, 5), (8, 14), (40, 60)):
            print(name, f"{low} to {high} degrees up", "#%02x%02x%02x" % tuple(int(v) for v in a[180 - high * 2 : 180 - low * 2].mean((0, 1))))


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    surfaces()
    leaves()
    skies()
