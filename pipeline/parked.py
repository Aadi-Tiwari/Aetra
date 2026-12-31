"""Finds parked cars in the sharp photo around the hospital, so the page can stand 3D ones in the same places.

A car is a spot of one known size that differs from the pavement around it. Every place on the pavement is
tried at 12 angles, and the best fits are kept. It finds most cars, not all of them. The flat cars are then
painted out of the photo, so run photo.py again afterwards.

    uv run --with scipy --with pillow python ../pipeline/parked.py [picture-to-check.png]   (run from backend/)
"""

import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import shapely
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage, signal
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "pipeline"))
from frame import Frame  # noqa: E402
from photo import CACHE, NEAR, OUT  # noqa: E402

LONG, WIDE = 4.5, 1.8  # metres
ANGLES = 12


def footprints(key, n):
    f = Frame(key)
    with np.load(CACHE / f"buildings_{key}.npz", allow_pickle=True) as d:
        geoms = shapely.from_wkb(d["wkb"])
    geoms = shapely.set_coordinates(geoms, f.xy(shapely.get_coordinates(geoms)))
    image = Image.new("L", (n, n))
    draw = ImageDraw.Draw(image)
    for g in geoms[shapely.intersects(geoms, shapely.box(-NEAR, -NEAR, NEAR, NEAR))]:
        for part in getattr(g, "geoms", [g]):
            draw.polygon([((x + NEAR) / (2 * NEAR) * n, (NEAR - y) / (2 * NEAR) * n) for x, y in part.exterior.coords], fill=255)
    return np.asarray(image.filter(ImageFilter.MaxFilter(9))) > 0


def boxes(angle, m):
    """The car, and the strip of pavement along its two long sides, as weights that each add up to one."""
    r = int(np.ceil(4.2 / m))
    y, x = np.mgrid[-r : r + 1, -r : r + 1] * m
    along, across = x * np.cos(angle) - y * np.sin(angle), x * np.sin(angle) + y * np.cos(angle)
    car = (np.abs(along) < LONG / 2) & (np.abs(across) < WIDE / 2)
    ends = (np.abs(across) < WIDE / 2) & (np.abs(along) > LONG / 2 + 0.3) & (np.abs(along) < LONG / 2 + 1.3)
    sides = (np.abs(along) < LONG / 2) & (np.abs(across) > WIDE / 2 + 0.15) & (np.abs(across) < WIDE / 2 + 0.65)
    return [k.astype(np.float32) / k.sum() for k in (car, ends, sides)]


def find(photo, solid):
    n = photo.size[0]
    m = 2 * NEAR / n
    a = np.asarray(photo).astype(np.float32)
    small = photo.resize((n // 4, n // 4), Image.Resampling.BOX).filter(ImageFilter.MedianFilter(11))
    ground = np.asarray(small.resize((n, n), Image.Resampling.BILINEAR)).astype(np.float32)
    green = (2 * a[..., 1] - a[..., 0] - a[..., 2]) > 14
    paved = (ground.max(2) - ground.min(2) < 30) & (ground.mean(2) > 105) & ~solid
    paved &= ndimage.uniform_filter(green.astype(np.float32), int(5 / m)) < 0.1
    light = (a - ground).mean(2)
    colour = (a.max(2) - a.min(2)) - (ground.max(2) - ground.min(2))
    # Dark spots count for less, because most of them are shadows.
    odd = np.where(light > 0, light, -0.55 * light) + 1.1 * np.clip(colour - 12, 0, None)
    odd = np.clip(odd, 0, 90) * ~green
    best, turn = np.full((n, n), -1e9, np.float32), np.zeros((n, n), np.float32)

    def fit(angle):
        car, ends, sides = (signal.oaconvolve(odd, w[::-1, ::-1], mode="same") for w in boxes(angle, m))
        return angle, car - 0.75 * ends - 0.6 * sides

    with ThreadPoolExecutor(6) as pool:
        for angle, score in pool.map(fit, [np.pi * k / ANGLES for k in range(ANGLES)]):
            better = score > best
            best[better], turn[better] = score[better], angle
    best[~paved] = 0
    peak = (best == ndimage.maximum_filter(best, int(2.0 / m) | 1)) & (best > 15)
    v, u = np.nonzero(peak)
    order = np.argsort(-best[v, u])
    taken, cars = [], []
    for i in order:  # strongest first, and no two on the same spot
        x, y, t = u[i] * m - NEAR, NEAR - v[i] * m, turn[v[i], u[i]]
        c, s = np.cos(t), np.sin(t)
        near = [q for q in taken if abs(q[0] - x) < 5 and abs(q[1] - y) < 5]
        if any(abs((x - p) * c + (y - q) * s) < 3.9 and abs((y - q) * c - (x - p) * s) < 1.95 for p, q in near):
            continue
        taken.append((x, y))
        tint = np.median(a[max(0, v[i] - 2) : v[i] + 3, max(0, u[i] - 2) : u[i] + 3].reshape(-1, 3), axis=0)
        cars.append((x, y, t, *tint, best[v[i], u[i]]))
    return settle(np.array(cars)), ground, odd * paved


def settle(cars):
    """Parked cars stand in rows. One on its own, or at an angle nobody else has, needs to be very clear to stay."""
    at, turn, score = cars[:, :2], cars[:, 2], cars[:, -1]
    pairs = cKDTree(at).query_ball_point(at, 9)
    same = np.array([sum(j != i and abs(np.sin(turn[i] - turn[j])) < 0.3 for j in near) for i, near in enumerate(pairs)])
    return cars[(same >= 2) | ((same == 1) & (score > 20)) | (score > 38)][:, :-1]


def paint_out(photo, cars, ground, odd):
    """The same photo with the pavement's own colour where the found cars stood."""
    n = photo.size[0]
    mask = Image.new("L", (n, n))
    outline(ImageDraw.Draw(mask), cars, n, 1.35, fill=255)
    # Around the found cars, whatever else stands out on the pavement goes too: shadows and cars that were missed.
    lots = Image.new("L", (n, n))
    outline(ImageDraw.Draw(lots), cars, n, 5.0, fill=255)
    rest = ndimage.binary_dilation((odd > 9) & (np.asarray(lots) > 0), iterations=2)
    mask = Image.fromarray(np.maximum(np.asarray(mask), rest * np.uint8(255)))
    soft = np.asarray(mask.filter(ImageFilter.GaussianBlur(1.6))).astype(np.float32)[..., None] / 255
    a = np.asarray(photo).astype(np.float32)
    grain = a - np.asarray(photo.filter(ImageFilter.GaussianBlur(3))).astype(np.float32)
    still = ground + np.roll(grain, (90, 140), axis=(0, 1)).clip(-6, 6)
    return Image.fromarray((a * (1 - soft) + still * soft).clip(0, 255).astype(np.uint8))


def outline(draw, cars, n, grow=1.0, **how):
    k = n / (2 * NEAR)
    for x, y, t, *_ in cars:
        c, s = np.cos(t), np.sin(t)
        draw.polygon([((x + NEAR + (c * e - s * w) * grow) * k, (NEAR - y - (s * e + c * w) * grow) * k) for e, w in ((LONG / 2, WIDE / 2), (-LONG / 2, WIDE / 2), (-LONG / 2, -WIDE / 2), (LONG / 2, -WIDE / 2))], **how)


if __name__ == "__main__":
    photo = Image.open(CACHE / "photo_chicago_near.jpg").convert("RGB")
    n = photo.size[0]
    cars, ground, odd = find(photo, footprints("chicago", n))
    out = np.zeros(len(cars), dtype=[("p", "<i2", 2), ("a", "u1"), ("c", "u1", 3)])
    out["p"] = np.round(cars[:, :2] * 40)
    out["a"] = np.round(cars[:, 2] / (2 * np.pi) * 255)
    out["c"] = cars[:, 3:].clip(0, 255)
    (OUT / "chicago" / "parked.bin").write_bytes(out.tobytes())
    clean = paint_out(photo, cars, ground, odd)
    clean.save(CACHE / "photo_chicago_near_clear.jpg", quality=95)
    print(len(cars), "parked cars")
    if len(sys.argv) > 1:
        shown = photo.copy()
        outline(ImageDraw.Draw(shown), cars, n, outline=(0, 255, 255))
        box = (n // 2 - 700, n // 2 - 400, n // 2 + 100, n // 2 + 400)
        both = Image.new("RGB", (1600, 800))
        both.paste(shown.crop(box), (0, 0))
        both.paste(clean.crop(box), (800, 0))
        both.save(sys.argv[1])
