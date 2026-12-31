"""Corrects building heights with public laser scans.

The open data takes some heights from the treetops above a house, which turned garages into towers, and has none for
other buildings. This reads the real roofs from the USGS scans, where every point is already marked as building, tree
or ground. Run it before build.py.

    uv run --group geo --with "laspy[lazrs]" python ../pipeline/roofs.py   (run from backend/)
"""

import io
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen

import laspy
import numpy as np
import shapely
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "pipeline"))
from frame import Frame  # noqa: E402

CACHE = ROOT / "backend" / "geo_cache"
SCANS = "https://s3-us-west-2.amazonaws.com/usgs-lidar-public"
# Only these two cities have the problem. The others have few trees over roofs, or measured heights.
CITIES = {"chicago": "USGS_LPC_IL_4County_Cook_2017_LAS_2019", "houston": "TX_Coastal_B1_2018"}
GROUND, ROOF = 2, 6
DEEP = 8  # how far down the scan's own levels to read, one or two points a square metre
CLOSE = 900  # metres around a hospital, where people zoom in
LOW, TALL = 5, 25  # metres. Trees here do not reach higher, so anything taller is a real tower.
SMALL = 500  # square metres


def usual(xy, area, height, near=60, count=15):
    """The middle height of the closest buildings of about the same size."""
    _, j = cKDTree(xy).query(xy, k=near + 1)
    j = j[:, 1:]
    alike = np.abs(np.log(area[j] / area[:, None])) < 0.5
    use = alike & (np.cumsum(alike, 1) <= count) & np.isfinite(height[j])
    value = np.sort(np.where(use, height[j], np.inf), 1)
    n = use.sum(1)
    return np.where(n >= 5, value[np.arange(len(value)), np.maximum(n - 1, 0) // 2], np.nan)


def buildings(key):
    """The ones people can zoom in on that have no height, or one that a tree could have made too tall."""
    f = Frame(key)
    with np.load(CACHE / f"buildings_{key}.npz", allow_pickle=True) as d:
        geoms, height = shapely.from_wkb(d["wkb"]), d["height"]
    geoms = shapely.set_coordinates(geoms, f.xy(shapely.get_coordinates(geoms)))
    xy, area = shapely.get_coordinates(shapely.centroid(geoms)), shapely.area(geoms)
    index = np.flatnonzero((np.abs(xy).max(1) < f.half) & (area > 28))
    geoms, xy, area, height = geoms[index], xy[index], area[index], height[index]
    normal = usual(xy, area, height)
    hospitals = json.loads((ROOT / "web" / "public" / "data" / key / "city.json").read_text(encoding="utf8"))["hospitals"]
    spots = np.array([(h["x"], h["y"]) for h in hospitals if h["inside"]])
    seen = (np.hypot(*xy.T) < f.core * 1.05) | (cKDTree(spots).query(xy)[0] < CLOSE)
    use = seen & ~(height <= LOW) & ~(height >= TALL)
    return f, index[use], geoms[use], xy[use], area[use], height[use], normal[use]


class Scan:
    """One public laser scan, read piece by piece."""

    def __init__(self, name, f):
        self.base, self.f = f"{SCANS}/{name}", f
        about = json.loads(self.get("ept.json"))
        self.west, self.south, self.size = about["bounds"][0], about["bounds"][1], about["bounds"][3] - about["bounds"][0]

    def get(self, path):
        for attempt in range(4):
            try:
                with urlopen(f"{self.base}/{path}", timeout=60) as r:
                    return r.read()
            except OSError:
                if attempt == 3:
                    raise

    def pieces(self, xy, pool, reach=30):
        """The names of every piece that touches one of these places."""
        x, y = (xy / self.f.scale + [self.f.mx, self.f.my] - [self.west, self.south]).T
        wanted = {}
        for level in range(DEEP + 1):
            step, r = self.size / 2**level, reach / self.f.scale
            wanted[level] = {(int(a // step), int(b // step)) for dx in (-r, r) for dy in (-r, r) for a, b in zip(x + dx, y + dy)}
        names, todo, seen = {}, ["0-0-0-0"], set()
        while todo:
            seen.update(todo)
            lists, todo = list(pool.map(lambda n: json.loads(self.get(f"ept-hierarchy/{n}.json")), todo)), []
            for listed in lists:
                for name, count in listed.items():
                    level, i, j, _ = map(int, name.split("-"))
                    if level <= DEEP and (i, j) in wanted[level]:
                        if count == -1 and name not in seen:
                            todo.append(name)
                        elif count > 0:
                            names[name] = count
        return names

    def read(self, name):
        q = laspy.read(io.BytesIO(self.get(f"ept-data/{name}.laz")))
        kind = np.asarray(q.classification)
        keep = (kind == GROUND) | (kind == ROOF)
        x, y = (np.asarray(q.x)[keep] - self.f.mx) * self.f.scale, (np.asarray(q.y)[keep] - self.f.my) * self.f.scale
        return np.c_[x, y, np.asarray(q.z)[keep], kind[keep]].astype(np.float32)


def top(z, area):
    """The top of a roof from the points on it. On a small one, a few stray points come from the tree above."""
    return np.percentile(z[z < np.median(z) + 2.5], 90) if area < SMALL else np.percentile(z, 95)


def measure(points, geoms, xy, area):
    """Metres from the ground beside each building to the top of its roof. No roof found gives no number."""
    ground, roof = (points[points[:, 3] == kind] for kind in (GROUND, ROOF))
    beside = cKDTree(ground[:, :2]).query_ball_point(xy, 25)
    building, point = shapely.STRtree(shapely.points(roof[:, :2])).query(shapely.buffer(geoms, -0.4), predicate="contains")
    order = np.argsort(building, kind="stable")
    on = np.split(roof[point[order], 2], np.cumsum(np.bincount(building, minlength=len(geoms)))[:-1])
    return np.array([top(z, a) - np.median(ground[b, 2]) if len(z) >= 6 and len(b) >= 8 else np.nan for z, b, a in zip(on, beside, area)])


if __name__ == "__main__":
    for key in sys.argv[1:] or CITIES:
        f, index, geoms, xy, area, height, normal = buildings(key)
        with ThreadPoolExecutor(16) as pool:
            scan = Scan(CITIES[key], f)
            points = np.concatenate(list(pool.map(scan.read, scan.pieces(xy, pool))))
        roof = measure(points, geoms, xy, area)
        lower, new = height > roof + 2, np.isnan(height) & (roof > 2)
        # Trees hide some roofs from the laser too. If those stand out, they get the usual height of their neighbours.
        hidden = np.isnan(roof) & (area < SMALL) & (height > 7) & (height > normal + 2)
        change = lower | new | hidden
        np.savez_compressed(CACHE / f"roofs_{key}.npz", index=index[change], height=np.where(hidden, normal, roof)[change], measured=~hidden[change])
        print(key, len(xy), "buildings,", np.isfinite(roof).sum(), "roofs measured,", lower.sum(), "lowered,", new.sum(), "had no height,", hidden.sum(), "hidden and set like their neighbours")
