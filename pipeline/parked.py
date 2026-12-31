"""Finds the parked cars in the sharp photo around MetroSouth, so the page can stand 3D ones in the same places.

A small vehicle model that was trained on aerial photos gives every car's place, angle and size. The flat cars are
then painted out of the photo. The hospital closed in 2019, so most of its own lots are empty here. Run photo.py
again afterwards.

    uv run --no-project --with ultralytics --with scipy python ../pipeline/parked.py   (run from backend/)
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from scipy.spatial import cKDTree
from ultralytics import YOLO

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "pipeline"))
from photo import CACHE, NEAR, OUT  # noqa: E402

MODEL = "yolo11m-obb.pt"  # downloaded on first use
SIZE = 8192
METRE = 2 * NEAR / SIZE


def paint(pixels, u, v, long, wide, turn):
    """A car's colour from its hood, roof and trunk. The dark half of what is seen is windows and shadow."""
    a, b = np.meshgrid(np.linspace(-0.4, 0.4, 17) * long, np.linspace(-0.3, 0.3, 7) * wide)
    x = (u + a * np.cos(turn) - b * np.sin(turn)).astype(int).clip(0, SIZE - 1)
    y = (v + a * np.sin(turn) + b * np.cos(turn)).astype(int).clip(0, SIZE - 1)
    seen = pixels[y, x].reshape(-1, 3)
    return np.median(seen[np.argsort(seen.sum(1))[len(seen) // 2 :]], axis=0)


def vehicles(photo, model, tile=1024, step=896):
    """Every vehicle as x, y, length, width, angle in metres, and its colour. The surest one wins a spot."""
    found = []
    corners = [(x, y) for y in range(0, SIZE - 128, step) for x in range(0, SIZE - 128, step)]
    for i in range(0, len(corners), 8):
        group = corners[i : i + 8]
        pieces = [photo.crop((x, y, x + tile, y + tile)) for x, y in group]
        for (x, y), result in zip(group, model.predict(pieces, imgsz=tile, conf=0.2, verbose=False)):
            for box, kind, score in zip(*(v.cpu().numpy() for v in (result.obb.xywhr, result.obb.cls, result.obb.conf))):
                if model.names[int(kind)] == "small vehicle":
                    u, v, w, h, turn = box
                    found.append((u + x, v + y, max(w, h), min(w, h), turn if w >= h else turn + np.pi / 2, score))
    found = np.array(sorted(found, key=lambda q: -q[-1]))
    close = cKDTree(found[:, :2]).query_ball_point(found[:, :2], 1.4 / METRE)
    found = found[[min(near) == i for i, near in enumerate(close)]]
    pixels = np.asarray(photo)
    tint = [paint(pixels, *car[:5]) for car in found]
    return np.c_[found[:, 0] * METRE - NEAR, NEAR - found[:, 1] * METRE, found[:, 2:4] * METRE, -found[:, 4], np.array(tint)]


def paint_out(photo, cars, grow=0.45):
    """The same photo with the pavement around them where the cars stood."""
    mask = Image.new("L", (SIZE, SIZE))
    draw = ImageDraw.Draw(mask)
    for x, y, long, wide, turn, *_ in cars:
        along = np.array([np.cos(turn), np.sin(turn)]) * (long / 2 + grow)
        across = np.array([-np.sin(turn), np.cos(turn)]) * (wide / 2 + grow)
        draw.polygon([((x + p[0] + NEAR) / METRE, (NEAR - y - p[1]) / METRE) for p in (along + across, along - across, -along - across, across - along)], fill=255)
    a = np.asarray(photo).astype(np.float32)
    at = ndimage.distance_transform_edt(np.asarray(mask) > 0, return_distances=False, return_indices=True)
    fill = np.stack([ndimage.gaussian_filter(a[at[0], at[1], k], 6) for k in range(3)], 2)
    grain = a - np.asarray(photo.filter(ImageFilter.GaussianBlur(5))).astype(np.float32)
    soft = np.asarray(mask.filter(ImageFilter.GaussianBlur(1.5))).astype(np.float32)[..., None] / 255
    still = fill + np.roll(grain, (180, 280), axis=(0, 1)).clip(-8, 8)
    return Image.fromarray((a * (1 - soft) + still * soft).clip(0, 255).astype(np.uint8))


if __name__ == "__main__":
    model = YOLO(sys.argv[1] if len(sys.argv) > 1 else MODEL)
    photo = Image.open(CACHE / "photo_chicago_county.jpg").convert("RGB")
    cars = vehicles(photo, model)
    print(len(cars), "parked cars")
    out = np.zeros(len(cars), dtype=[("p", "<i2", 2), ("a", "u1"), ("c", "u1", 3)])
    out["p"] = np.round(cars[:, :2] * 40)
    out["a"] = np.round((cars[:, 4] % (2 * np.pi)) / (2 * np.pi) * 255)
    out["c"] = cars[:, 5:8].clip(0, 255)
    (OUT / "chicago" / "parked.bin").write_bytes(out.tobytes())
    paint_out(photo, cars).save(CACHE / "photo_chicago_county_clear.jpg", quality=95)
