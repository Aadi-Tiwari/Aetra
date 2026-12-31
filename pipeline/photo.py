"""Aerial photos for the page: the real ground and roofs, cleaned up and saved at two or three levels of detail."""

import io
import sys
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
SHARP = (
    "https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer/exportImage"
)
# Half-width in metres of the sharpest photo, around MetroSouth.
NEAR = 700


def near(key, half=NEAR, parts=4, size=1024):
    """The newest USGS photo, up to 30 cm a pixel, asked for in squares."""
    path = CACHE / f"photo_{key}_near.jpg"
    if path.exists():
        return
    f = Frame(key)
    reach = half / f.scale
    step = 2 * reach / parts

    def square(at):
        i, j = at
        left, top = f.mx - reach + i * step, f.my + reach - j * step
        query = {
            "bbox": f"{left},{top - step},{left + step},{top}",
            "bboxSR": 3857,
            "imageSR": 3857,
            "size": f"{size},{size}",
            "format": "png",
            "bandIds": "0,1,2",
            "f": "image",
        }
        for attempt in range(4):
            try:
                with urlopen(f"{SHARP}?{urlencode(query)}", timeout=60) as r:
                    return at, Image.open(io.BytesIO(r.read())).convert("RGB")
            except (OSError, ValueError):
                if attempt == 3:
                    raise

    big = Image.new("RGB", (parts * size, parts * size))
    with ThreadPoolExecutor(4) as pool:
        for (i, j), image in pool.map(square, [(i, j) for i in range(parts) for j in range(parts)]):
            big.paste(image, (i * size, j * size))
    big.save(path, quality=94)
    print(key, "near", big.size, flush=True)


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


def save(key):
    (OUT / key).mkdir(parents=True, exist_ok=True)
    if key == "chicago":
        near(key)
    for name in ("wide", "core", "near"):
        source = CACHE / f"photo_{key}_{name}.jpg"
        if not source.exists():
            continue
        # parked.py paints the flat parked cars out, because 3D ones stand there.
        clear = CACHE / f"photo_{key}_{name}_clear.jpg"
        source = clear if clear.exists() else source
        image = grade(Image.open(source).convert("RGB"), like=0.41)
        image = image.filter(ImageFilter.UnsharpMask(1.2, 60, 2))
        image.save(OUT / key / f"{name}.avif", quality=62 if name == "near" else 50, speed=5)
        image.resize((2048, 2048), Image.Resampling.LANCZOS).save(OUT / key / f"{name}-small.avif", quality=55, speed=5)
        print(key, name, round((OUT / key / f"{name}.avif").stat().st_size / 1e6, 2), "MB", flush=True)


if __name__ == "__main__":
    for city in sys.argv[1:] or VIEWS:
        save(city)
