"""Aerial photos for the page: the real ground and roofs, cleaned up and saved at several levels of detail.

Run build.py first: it says where the hospitals are.
"""

import io
import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "pipeline"))
from frame import VIEWS, Frame  # noqa: E402

CACHE = ROOT / "backend" / "geo_cache"
OUT = ROOT / "web" / "public" / "data"
# Free aerial photos, no key. The county's is twice as sharp as the USGS one, but only covers Cook County.
USGS = "https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer"
COUNTY = "https://gis.cookcountyil.gov/imagery/rest/services/CookOrtho2025/ImageServer"
# Half-width in metres of the photo around MetroSouth, and of the closest one around every hospital.
NEAR, SPOT = 700, 350


def fetch(server, key, x, y, half, size, parts=1):
    """A square photo around a place, asked for in parts x parts pieces and put back together."""
    f = Frame(key)
    reach, piece = half / f.scale, size // parts
    west, north, step = f.mx + x / f.scale - reach, f.my + y / f.scale + reach, 2 * reach / parts

    def square(at):
        left, top = west + at[0] * step, north - at[1] * step
        query = {
            "bbox": f"{left},{top - step},{left + step},{top}",
            "bboxSR": 3857,
            "imageSR": 3857,
            "size": f"{piece},{piece}",
            "format": "png",
            "bandIds": "0,1,2",
            "f": "image",
        }
        for attempt in range(5):
            try:
                with urlopen(f"{server}/exportImage?{urlencode(query)}", timeout=90) as r:
                    return at, Image.open(io.BytesIO(r.read())).convert("RGB")
            except (OSError, ValueError):
                if attempt == 4:
                    raise
                time.sleep(2 + 3 * attempt)

    big = Image.new("RGB", (size, size))
    with ThreadPoolExecutor(4) as pool:
        for (i, j), image in pool.map(square, [(i, j) for i in range(parts) for j in range(parts)]):
            big.paste(image, (i * piece, j * piece))
    return big


def grade(image, like=None):
    """Takes the summer haze off: deeper shadows and clearer colour. Holes in the photo become open water."""
    a = np.asarray(image).astype(np.float32) / 255
    hole = a.max(2) < 0.012
    if hole.mean() > 0.0002:
        wide = np.asarray(Image.fromarray((hole * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9))) > 0
        a[wide] = np.array([0.16, 0.30, 0.40])
    low = np.percentile(a[::8, ::8].reshape(-1, 3), 1.0, axis=0)
    high = np.percentile(a[::8, ::8].reshape(-1, 3), 99.85, axis=0)
    # Mostly one stretch for all three colours, so greys stay grey.
    low, high = (low * 0.6 + low.mean() * 0.4) * 0.7, high * 0.6 + high.mean() * 0.4
    a = ((a - low) / (high - low)).clip(0, 1)
    if like is not None:
        a = a ** (np.log(like) / np.log(np.median(a[::8, ::8].mean(2))))
    grey = a.mean(2, keepdims=True)
    # Shadows seen from the air are blue and some asphalt looks purple. Both go back to grey.
    a = (grey + (a - grey) * (0.35 + 0.97 * (grey / 0.32).clip(0, 1))).clip(0, 1)
    a[..., 1] += 0.85 * (np.minimum(a[..., 0], a[..., 2]) - a[..., 1]).clip(0, None)
    a = a * a * (3 - 2 * a) * 0.2 + a * 0.8
    return Image.fromarray((a * 255).astype(np.uint8))


def under(core, x, y, half, reach):
    """The part of a wider photo that a sharper one will lie on. `reach` is the wider one's half-width."""
    metre = 2 * reach / core.width
    return core.crop([round(v) for v in ((x - half + reach) / metre, (reach - y - half) / metre, (x + half + reach) / metre, (reach - y + half) / metre)])


def match(image, below):
    """Gives a sharp photo the same light and colour as the wider one below it."""
    want = np.asarray(below).reshape(-1, 3).astype(np.float32)
    have = np.asarray(image.resize(below.size, Image.Resampling.BOX)).reshape(-1, 3).astype(np.float32)
    a = (np.asarray(image).astype(np.float32) - have.mean(0)) * (want.std(0) / have.std(0)).clip(0.7, 1.3) + want.mean(0)
    return Image.fromarray(a.clip(0, 255).astype(np.uint8))


def soften(image, below, detail=0.6, own=0.4):
    """Takes the hard spring light out of the county's photo, which makes old asphalt look like snow."""
    def calm(photo):
        small = photo.resize((512, 512), Image.Resampling.BOX).filter(ImageFilter.GaussianBlur(6))
        return np.asarray(small.resize(image.size, Image.Resampling.BICUBIC)).astype(np.float32)

    mine = calm(image)
    a = mine * own + calm(below) * (1 - own) + (np.asarray(image).astype(np.float32) - mine) * detail
    return Image.fromarray(a.clip(0, 255).astype(np.uint8))


def write(image, path, quality):
    """Saves a photo, and one half as sharp for phones."""
    image = image.filter(ImageFilter.UnsharpMask(1.2, 60, 2))
    image.save(path.with_suffix(".avif"), quality=quality, speed=5)
    half = image.resize((image.width // 2, image.height // 2), Image.Resampling.LANCZOS)
    half.save(path.with_name(path.name + "-small.avif"), quality=55, speed=5)
    print(path.parent.name, path.name, round(path.with_suffix(".avif").stat().st_size / 1e6, 2), "MB", flush=True)


def close_up(key, h):
    """The photo around one hospital, kept so it is only asked for once."""
    path = CACHE / f"spot_{key}_{h['id']}.jpg"
    if not path.exists():
        fetch(USGS, key, h["x"], h["y"], SPOT, 2048).save(path, quality=94)
    return Image.open(path).convert("RGB")


def county(core, reach, clear=False):
    """The county's photo of the blocks around MetroSouth. parked.py makes the clear one, without the flat cars."""
    path, cleared = (CACHE / f"photo_chicago_county{end}.jpg" for end in ("", "_clear"))
    if not path.exists():
        fetch(COUNTY, "chicago", 0, 0, NEAR, 8192, 4).save(path, quality=95)
    if clear and cleared.exists():
        path = cleared
    below = under(core, 0, 0, NEAR, reach)
    return soften(match(grade(Image.open(path).convert("RGB"), like=0.41), below), below)


def save(key):
    folder = OUT / key
    (folder / "spots").mkdir(parents=True, exist_ok=True)
    reach = Frame(key).core
    wide, core = (grade(Image.open(CACHE / f"photo_{key}_{name}.jpg").convert("RGB"), like=0.41) for name in ("wide", "core"))
    write(wide, folder / "wide", 50)
    write(core, folder / "core", 50)
    hospitals = [h for h in json.loads((folder / "city.json").read_text("utf8"))["hospitals"] if h["inside"]]
    if key == "chicago":
        middle, clear = (2048, 2048, 6144, 6144), county(core, reach, clear=True)
        write(clear.resize((4096, 4096), Image.Resampling.LANCZOS), folder / "near", 55)
        # The front page stands 3D cars on the lots, so it gets the one without the flat cars.
        write(clear.crop(middle), folder / "spots" / "metrosouth-clear", 55)
        write(county(core, reach).crop(middle), folder / "spots" / "metrosouth", 55)
        hospitals = [h for h in hospitals if h["id"] != "metrosouth"]
    for h in hospitals:
        # A hospital at the edge of the view has no sharper photo around it to match.
        inside = max(abs(h["x"]), abs(h["y"])) + SPOT < reach
        base, size = (core, reach) if inside else (wide, Frame(key).half)
        write(match(grade(close_up(key, h), like=0.41), under(base, h["x"], h["y"], SPOT, size)), folder / "spots" / h["id"], 52)


if __name__ == "__main__":
    for city in sys.argv[1:] or VIEWS:
        save(city)
