"""One car for every 100 people who lost their closest emergency room, on real roads.

Each car starts at a real house whose closest emergency room was MetroSouth. It gets the quickest drive with
MetroSouth open, with it closed, and with an emergency center at the nearest health center.
Writes web/public/data/drives.json and streets.bin.gz for the map on the front page.
"""

import gzip
import json
import os
import sys
import zipfile
from pathlib import Path
from urllib.request import urlretrieve

import numpy as np
import shapefile
import shapely
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "pipeline"))
import build  # noqa: E402  (also moves into backend/, where the street files are)
from frame import Frame  # noqa: E402

OUT = ROOT / "web" / "public" / "data"
PEOPLE = 100
CLEAR = 9999.0


def houses(f, tracts):
    """Real single-home-sized buildings inside each census tract, as metre coordinates."""
    with np.load(build.CACHE / "buildings_chicago.npz", allow_pickle=True) as d:
        g = shapely.from_wkb(d["wkb"])
    c = shapely.centroid(g)
    lonlat = np.c_[shapely.get_x(c), shapely.get_y(c)]
    area = shapely.area(shapely.set_coordinates(g, f.xy(shapely.get_coordinates(g))))
    lonlat = lonlat[(area > 70) & (area < 330)]
    where = shapely.STRtree(shapely.points(lonlat))
    out = {}
    path = build.CACHE / "tracts_17.zip"
    if not path.exists():
        urlretrieve("https://www2.census.gov/geo/tiger/GENZ2020/shp/cb_2020_17_tract_500k.zip", path)
    with zipfile.ZipFile(path) as z:
        name = next(n[:-4] for n in z.namelist() if n.endswith(".shp"))
        parts = {e: z.open(f"{name}.{e}") for e in ("shp", "shx", "dbf")}
        with shapefile.Reader(**parts) as reader:
            for i, r in enumerate(reader.iterRecords(fields=["GEOID"])):
                if r["GEOID"] in tracts:
                    shape = shapely.geometry.shape(reader.shape(i).__geo_interface__)
                    out[r["GEOID"]] = f.xy(lonlat[where.query(shape, predicate="contains")])
    return out


def shares(pop):
    """Whole cars per tract that add up to the whole population."""
    exact = pop / PEOPLE
    n = np.floor(exact).astype(int)
    left = round(exact.sum()) - n.sum()
    n[np.argsort(n - exact)[:left]] += 1
    return n


def main():
    f = Frame("chicago")
    region = build.Region("chicago")
    city = json.loads((OUT / "chicago" / "city.json").read_text())
    hs = build.sites("chicago", region)
    shut = next(i for i, h in enumerate(hs) if h["id"] == "metrosouth")
    clinic = next(c for c in build.centers(region) if c["id"] == city["sites"][0]["id"])
    targets = np.array([h["node"] for h in hs] + [clinic["node"]])
    dist, back = dijkstra(region.graph, directed=False, indices=targets, return_predecessors=True)

    lost = [t for t in city["tracts"] if t[8] == shut]
    count = shares(np.array([t[1] for t in lost]))
    homes = houses(f, {t[0] for t in lost})
    # A house joins the nearest street corner that has a way to the hospital.
    corners = np.unique(region.edges[:, :2].astype(int))
    xy = f.xy(region.coords)
    ok = corners[np.isfinite(dist[shut, corners])]
    tree = cKDTree(xy[ok])
    rng = np.random.default_rng(2019)

    pair = {}
    for a, b, m, tlid in region.edges:
        k = (min(int(a), int(b)), max(int(a), int(b)))
        if k not in pair or m < pair[k][0]:
            pair[k] = (m, int(tlid), int(a))

    cars, want = [], set()
    for t, n in zip(lost, count, strict=True):
        pool = homes[t[0]]
        near = ok[tree.query(pool)[1]]
        # The page counts whole tracts, but some houses in them were closer to another hospital.
        first = dist[:-1, near].argmin(0) == shut
        pool, near = pool[first], near[first]
        for i in rng.choice(len(pool), n, replace=len(pool) < n):
            p, node = pool[i], int(near[i])
            minutes = dist[:, node].copy()
            minutes[[shut, -1]] = CLEAR
            goals = [shut, int(np.argmin(minutes))]
            goals.append(len(targets) - 1 if dist[-1, node] < minutes.min() else goals[1])
            cars.append((p, node, goals))

    def path(node, goal):
        steps = []
        while node != targets[goal]:
            q = int(back[goal, node])
            m, tlid, first = pair[(min(node, q), max(node, q))]
            steps.append((tlid, first != node, m))
            want.add(tlid)
            node = q
        return steps

    paths = [[path(node, g) for g in goals] for _, node, goals in cars]
    shapes = {}
    with shapefile.Reader("17031.zip", encodingErrors="replace") as reader:
        for i, r in enumerate(reader.iterRecords(fields=["TLID"])):
            if int(r["TLID"]) in want:
                shapes[int(r["TLID"])] = f.xy(reader.shape(i).points)

    def line(home, steps):
        """[x, y, clear minutes] along the drive, with only the bends that show on a map."""
        pts, now = [np.r_[home, 0.0]], 0.0
        for tlid, flip, m in steps:
            q = shapes[tlid][::-1] if flip else shapes[tlid]
            d = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]
            pts += [np.r_[p, now + m * s] for p, s in zip(q, d / max(d[-1], 1e-6), strict=True)]
            now += m
        pts = np.array(pts)
        keep = shapely.get_coordinates(shapely.simplify(shapely.linestrings(pts[:, :2]), 9))
        rows, j = [], 0
        for k in keep:
            while not np.allclose(pts[j, :2], k):
                j += 1
            rows.append(pts[j])
        return [v for r in rows for v in (round(r[0]), round(r[1]), round(r[2] * 100))]

    traffic = city["traffic"]
    out, minutes = [], []
    for (home, _, goals), steps in zip(cars, paths, strict=True):
        lines = [line(home, s) for s in steps]
        if goals[2] == goals[1]:
            lines[2] = 0  # the center does not help this car
        out.append([goals[1], *lines])
        minutes.append([sum(s[2] for s in p) for p in steps])
    real = traffic["start"] + traffic["slope"] * np.array(minutes)
    print(len(cars), "cars, average minutes", real.mean(0).round(2), "after 10:", (real <= 10).mean(0).round(3))
    goal = np.array([c[2][1] for c in cars])
    print({hs[g]["name"]: round(float((goal == g).mean()), 3) for g in np.unique(goal)})
    assert all(np.argmin(dist[:-1, c[1]]) == shut for c in cars)

    reach = np.array([[p[0], p[1]] for c in out for q in c[1:] if q for p in np.reshape(q, (-1, 3))])
    lo, hi = reach.min(0) - 900, reach.max(0) + 900
    print("map", lo, hi)
    used = sorted({int(g) for g in goal})
    spots = city["hospitals"]
    data = {
        "people": PEOPLE,
        "start": traffic["start"],
        "slope": traffic["slope"],
        "box": [*map(round, lo), *map(round, hi)],
        "hospitals": [{"name": spots[g]["name"], "x": spots[g]["x"], "y": spots[g]["y"]} for g in [shut, *used]],
        "clinic": {k: city["sites"][0][k] for k in ("name", "x", "y")},
        "cars": [[used.index(c[0]) + 1, *c[1:]] for c in out],
    }
    (OUT / "drives.json").write_text(json.dumps(data, separators=(",", ":")))

    rows = []
    with shapefile.Reader("17031.zip", encodingErrors="replace") as reader:
        for i, r in enumerate(reader.iterRecords(fields=["MTFCC"])):
            if r["MTFCC"] not in build.CLASS:
                continue
            q = f.xy(reader.shape(i).points)
            if (q.max(0) < lo).any() or (q.min(0) > hi).any():
                continue
            q = shapely.get_coordinates(shapely.simplify(shapely.linestrings(q), 7))
            kind = np.full(len(q) - 1, build.CLASS[r["MTFCC"]])
            rows.append(np.c_[q[:-1], q[1:], kind])
    seg = np.round(np.vstack(rows)).astype("<i2")
    seg = seg[np.argsort(seg[:, 4], kind="stable")]
    (OUT / "streets.bin.gz").write_bytes(gzip.compress(seg.tobytes(), 9))

    lakes = build.water("chicago", f)
    frame = shapely.box(*lo, *hi)
    pools = []
    for outer, holes in build.rings(lakes, f):
        p = shapely.intersection(shapely.make_valid(shapely.Polygon(outer, holes)), frame)
        for g in getattr(p, "geoms", [p]):
            if g.geom_type == "Polygon" and g.area > 9000:
                g = shapely.simplify(g, 8)
                pools.append([[round(v) for q in r.coords[:-1] for v in q] for r in [g.exterior, *g.interiors]])
    data["water"] = pools
    (OUT / "drives.json").write_text(json.dumps(data, separators=(",", ":")))
    for n in ("drives.json", "streets.bin.gz"):
        print(n, round(os.path.getsize(OUT / n) / 1e3), "KB")
    print(len(seg), "street pieces", len(pools), "water shapes", len(gzip.compress((OUT / "drives.json").read_bytes())) // 1000, "KB zipped")


if __name__ == "__main__":
    main()
