"""Fetch the open layers around each city view: water, place names, aerial photo, terrain."""

import io
import sys
from concurrent.futures import ThreadPoolExecutor
from math import pi
from pathlib import Path
from urllib.request import urlopen

import numpy as np
import pyarrow.parquet as pq
import shapely
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
sys.path.insert(0, str(ROOT / "pipeline"))
from frame import VIEWS, Frame  # noqa: E402

CACHE = ROOT / "backend" / "geo_cache"
TILES = (
    "https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/"
    "tile/{z}/{y}/{x}"
)
TERRAIN = "https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png"


def photo(key, half, size, name, z):
    """Aerial photo from USGS The National Map (USDA NAIP, public domain), north up."""
    path = CACHE / f"photo_{key}_{name}.jpg"
    if path.exists():
        return
    f = Frame(key)
    reach = half / f.scale
    world = 2 * pi * 6378137
    unit = world / 2**z
    left, top = f.mx - reach + world / 2, world / 2 - (f.my + reach)
    right, bottom = left + 2 * reach, top + 2 * reach
    tx = range(int(left // unit), int(right // unit) + 1)
    ty = range(int(top // unit), int(bottom // unit) + 1)
    big = Image.new("RGB", (len(tx) * 256, len(ty) * 256))

    def tile(xy):
        for attempt in range(4):
            try:
                with urlopen(TILES.format(z=z, x=xy[0], y=xy[1]), timeout=20) as r:
                    return xy, Image.open(io.BytesIO(r.read())).convert("RGB")
            except (OSError, ValueError):
                if attempt == 3:
                    raise

    with ThreadPoolExecutor(8) as pool:
        for (x, y), image in pool.map(tile, [(x, y) for x in tx for y in ty]):
            big.paste(image, ((x - tx[0]) * 256, (y - ty[0]) * 256))
    k = 256 / unit
    crop = [
        (left - tx[0] * unit) * k,
        (top - ty[0] * unit) * k,
        (right - tx[0] * unit) * k,
        (bottom - ty[0] * unit) * k,
    ]
    out = big.resize((size, size), Image.Resampling.LANCZOS, box=crop)
    out.save(path, quality=93)
    print(key, name, out.size, len(tx) * len(ty), "tiles", flush=True)


def terrain(key, n=512, z=12):
    path = CACHE / f"terrain_{key}.npy"
    if path.exists():
        return
    f = Frame(key)
    world = 2 * pi * 6378137
    count = 2**z
    axis = (np.arange(n) / (n - 1) * 2 - 1) * f.half / f.scale
    px = ((f.mx + axis) / world + 0.5) * count * 256
    py = (0.5 - (f.my - axis) / world) * count * 256
    tx = range(int(px.min() // 256), int(px.max() // 256) + 1)
    ty = range(int(py.min() // 256), int(py.max() // 256) + 1)
    big = np.zeros((len(ty) * 256 + 1, len(tx) * 256 + 1), np.float32)

    def tile(xy):
        x, y = xy
        with urlopen(TERRAIN.format(z=z, x=x, y=y), timeout=60) as r:
            a = np.asarray(Image.open(io.BytesIO(r.read())).convert("RGB")).astype(float)
        return xy, a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768

    with ThreadPoolExecutor(8) as pool:
        for (x, y), a in pool.map(tile, [(x, y) for x in tx for y in ty]):
            j, i = (y - ty[0]) * 256, (x - tx[0]) * 256
            big[j : j + 256, i : i + 256] = a
    big[-1], big[:, -1] = big[-2], big[:, -2]
    gx, gy = np.meshgrid(px - tx[0] * 256 - 0.5, py - ty[0] * 256 - 0.5)
    gx, gy = gx.clip(0, big.shape[1] - 2), gy.clip(0, big.shape[0] - 2)
    i, j = gx.astype(int), gy.astype(int)
    u, v = gx - i, gy - j
    out = (
        big[j, i] * (1 - u) * (1 - v)
        + big[j, i + 1] * u * (1 - v)
        + big[j + 1, i] * (1 - u) * v
        + big[j + 1, i + 1] * u * v
    )
    np.save(path, out.astype(np.float32))
    print(key, "terrain", out.min().round(1), out.max().round(1), flush=True)


def shapes(key, collection, columns):
    """Overture polygons that touch the view, clipped to it."""
    import buildings
    import overture

    path = CACHE / f"{collection}_{key}.npz"
    if path.exists():
        return
    f = Frame(key)
    box = f.bounds()
    tasks = [
        t
        for item in buildings.items(collection, box)
        for t in buildings.groups(item, box)
    ]
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(overture.chunk, tasks))
    geoms, rows = [], []
    area = shapely.box(*box)
    for item, i in tasks:
        with overture.Window(overture.chunk((item, i)), item[1]) as w:
            t = pq.ParquetFile(w, metadata=overture.footer(item)).read_row_group(
                i, columns=["geometry", *columns]
            )
        g = shapely.from_wkb(t["geometry"].to_numpy(zero_copy_only=False))
        keep = shapely.intersects(g, area)
        for k in np.where(keep)[0]:
            row = {c: t[c][int(k)].as_py() for c in columns}
            name = row.pop("names", None) or {}
            geoms.append(shapely.to_wkb(g[k]))
            rows.append([name.get("primary") or "", *[str(v) for v in row.values()]])
    np.savez_compressed(path, wkb=np.array(geoms, dtype=object), rows=np.array(rows))
    print(key, collection, len(rows), flush=True)


if __name__ == "__main__":
    for city in sys.argv[1:] or VIEWS:
        v = VIEWS[city]
        photo(city, v["half"], 4096, "wide", 14)
        photo(city, v["core"], 4096, "core", 16)
        terrain(city)
        shapes(city, "water", ["subtype", "class"])
        shapes(city, "division_area", ["names", "subtype", "class"])
