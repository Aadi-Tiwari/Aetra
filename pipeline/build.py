"""Build everything the website needs for one city, with no server left to run.

For every street corner this stores the drive time to the four nearest emergency hospitals.
The browser can then close up to three hospitals and get the exact new answer, because the
next open hospital is already in the list.
"""

import gzip
import json
import os
import sys
from pathlib import Path
from urllib.request import urlretrieve

import numpy as np
import shapefile
import shapely
from PIL import Image, ImageDraw
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.spatial import cKDTree
from shapely.geometry import shape

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
os.chdir(ROOT / "backend")
from access import centers  # noqa: E402
from engine import Region  # noqa: E402
from frame import VIEWS, Frame  # noqa: E402
from names import pretty  # noqa: E402
from prepare import REGIONS  # noqa: E402
from records import BRIDGE, CONCRETE, looks  # noqa: E402

CACHE = ROOT / "backend" / "geo_cache"
OUT = ROOT / "web" / "public" / "data"
TITLES = {
    "chicago": "Chicago's South Side and suburbs",
    "sf": "San Francisco",
    "houston": "Houston",
    "fresno": "Fresno",
    "nyc": "New York City",
}
CLASS = {"S1100": 3, "S1200": 2, "S1400": 1, "S1630": 2}
UNIT = 0.5  # metres per stored integer step
NEVER = 65535


def write(key, name, array):
    path = OUT / key / f"{name}.bin.gz"
    path.write_bytes(gzip.compress(array.tobytes(), 9))
    return path.stat().st_size


LEFT_OUT = {
    "ny1164": "BronxCare, Fulton campus: psychiatric emergencies only",
    "ca106384200": "UCSF Mission Bay: emergency room for children only",
    "ca106204019": "Valley Children's Hospital: children only",
    "ca106410828": "Seton Coastside: still open on the state's list, emergency room closed April 1, 2024",
    "140082": "Weiss Memorial: still in the federal file, emergency room closed Aug 8, 2025",
    "140084": "Vista Medical Center East: closed Dec 1, 2026",
    "140100": "City of Hope in Zion: cancer hospital",
    # Houston counts general hospitals with at least 40 beds only. These are smaller or specialized.
    "450674": "Woman's Hospital of Texas: women's care only",
    "450804": "Texas Orthopedic Hospital: orthopedic surgery",
    "450831": "Surgery Specialty Hospitals of America: surgery",
    "670005": "Memorial Hermann Surgical Hospital Kingwood: surgery",
    "670008": "Memorial Hermann Houston Physicians Hospital: surgery",
    "670102": "AD Hospital East: small emergency hospital",
    "670109": "Baytown Medical Center: small emergency hospital",
    "670115": "Cleveland Emergency Hospital: small emergency hospital",
    "670135": "Altus Houston Hospital: small emergency hospital",
    "670266": "Townsen Memorial Hospital: small surgical hospital",
    "670320": "East Houston Medical Center: small emergency hospital",
    "451311": "Sweeny Community Hospital: 16 beds",
    "451320": "Bayside Community Hospital: 14 beds",
    "451328": "Winnie Community Hospital: 25 beds",
    "451375": "Liberty Dayton Regional Medical Center: 25 beds",
    "670059": "St. Luke's Lakeside Hospital: 30 beds",
    "670267": "The Woodlands Specialty Hospital: small emergency hospital",
    "670314": "St. Michael's Elite Hospital: 7 beds",
}


def sites(key, region):
    """Emergency hospitals: the state's own list in California and New York, the federal list elsewhere."""
    state = json.loads((ROOT / "data" / "state_hospitals.json").read_text())
    extra = json.loads((ROOT / "data" / "extra_hospitals.json").read_text())
    added = [h for h in extra if h["region"] == key and h["lat"]]
    placed = {h["id"] for h in added}
    found = [
        *(h for h in state if h["region"] == key),
        *(h for h in region.sites if h["state"] not in ("CA", "NY") and h["id"] not in placed),
        *added,
    ]
    rows = [
        {"id": h["id"], "name": pretty(h["name"]), "lon": h["lon"], "lat": h["lat"], "of": h.get("of")}
        for h in found
        if h["id"] not in LEFT_OUT
    ]
    scale = np.array([111.2 * np.cos(np.radians(region.coords[:, 1].mean())), 111.2])
    # Only streets that connect to the rest: one that touches no other street leads nowhere.
    _, piece = connected_components(region.graph, directed=False)
    main = np.flatnonzero(piece == np.bincount(piece).argmax())
    tree = cKDTree(region.coords[main] * scale)
    km, i = tree.query(np.array([[h["lon"], h["lat"]] for h in rows]) * scale)
    for h, d, n in zip(rows, km, main[i], strict=True):
        h["node"], h["snap_km"] = int(n), round(float(d), 3)
        # People are counted in one county, so a closure across its line can't be worked out.
        h["counted"] = h["node"] < region.meta["counted_corners"]
    # More than 1 km from the street data means the hospital is too far away to matter.
    return [h for h in rows if h["snap_km"] <= 1]


def times(region, nodes):
    parts = [
        dijkstra(region.graph, directed=region.directed, indices=nodes[i : i + 8])
        for i in range(0, len(nodes), 8)
    ]
    return np.vstack(parts).astype(np.float32)


def nearest4(dist):
    order = np.argpartition(dist, 3, axis=0)[:4]
    t = np.take_along_axis(dist, order, 0)
    rank = np.argsort(t, axis=0, kind="stable")
    return np.take_along_axis(t, rank, 0), np.take_along_axis(order, rank, 0)


def stored(minutes):
    """Minutes as hundredths, with a marker for 'cannot be reached'."""
    ok = np.isfinite(minutes)
    return np.where(ok, np.minimum(np.where(ok, minutes, 0) * 100, NEVER - 1), NEVER)


def roads(key, region, f, t4, i4, extra=()):
    index = {}
    for a, b, _, tlid in region.edges:
        index[int(tlid)] = (int(a), int(b))
    out = []
    box = shapely.box(*f.bounds())
    west, south, east, north = f.bounds()
    for county in REGIONS[key][1]:
        with shapefile.Reader(f"{county}.zip", encodingErrors="replace") as reader:
            for i, r in enumerate(reader.iterRecords(fields=["TLID", "MTFCC"])):
                if r["MTFCC"] not in CLASS or int(r["TLID"]) not in index:
                    continue
                shape = reader.shape(i)
                x0, y0, x1, y1 = shape.bbox
                if x1 < west or x0 > east or y1 < south or y0 > north:
                    continue
                out.append((int(r["TLID"]), CLASS[r["MTFCC"]], shape.points))
    del box
    rows = []
    for tlid, kind, points in out:
        a, b = index[tlid]
        pts = f.xy(points)
        line = shapely.simplify(shapely.linestrings(pts), 2.5)
        pts = shapely.get_coordinates(line)
        d = np.r_[0, np.cumsum(np.hypot(*np.diff(pts, axis=0).T))]
        if not d[-1]:
            continue
        rows.append((pts, d / d[-1], a, b, kind))
    count = sum(len(r[0]) - 1 for r in rows)
    seg = np.zeros(
        count,
        dtype=[
            ("p", "<i2", 4),
            ("t", "<u2", 8),
            ("i", "u1", 6),
            ("k", "u1"),
            ("pad", "u1"),
        ],
    )
    more = np.zeros((count, len(extra), 2), "<u2")
    at = 0

    def along(minutes, a, b, share):
        ta, tb = minutes[a], minutes[b]
        if not np.isfinite(ta + tb):
            return np.full(len(share), NEVER)
        return stored(ta + (tb - ta) * share)

    for pts, share, a, b, kind in rows:
        n = len(pts) - 1
        q = np.round(pts / UNIT).clip(-32767, 32767)
        s = seg[at : at + n]
        s["p"] = np.c_[q[:-1], q[1:]]
        for r in range(4):
            v = along(t4[r], a, b, share)
            s["t"][:, r], s["t"][:, 4 + r] = v[:-1], v[1:]
        for r, minutes in enumerate(extra):
            v = along(minutes, a, b, share)
            more[at : at + n, r] = np.c_[v[:-1], v[1:]]
        s["i"] = [*i4[:3, a], *i4[:3, b]]
        s["k"] = kind
        at += n
    x = (seg["p"][:, 0].astype(float) + seg["p"][:, 2]) / 2 * UNIT
    y = (seg["p"][:, 1].astype(float) + seg["p"][:, 3]) / 2 * UNIT
    inside = (np.abs(x) <= f.half) & (np.abs(y) <= f.half)
    seg, more = seg[inside], more[inside]
    # Main roads first, then nearest streets, so slower computers can draw fewer.
    x = (seg["p"][:, 0].astype(float) + seg["p"][:, 2]) / 2 * UNIT
    y = (seg["p"][:, 1].astype(float) + seg["p"][:, 3]) / 2 * UNIT
    order = np.argsort(np.hypot(x, y) - 6000 * (seg["k"] > 1), kind="stable")
    return seg[order], more[order]


def sample(image, half, x, y):
    n = image.shape[0]
    i = ((x + half) / (2 * half) * n).astype(int).clip(0, n - 1)
    j = ((half - y) / (2 * half) * n).astype(int).clip(0, n - 1)
    return image[j, i]


def photos(key):
    return {
        n: np.asarray(Image.open(CACHE / f"photo_{key}_{n}.jpg")).astype(np.float32)
        for n in ("wide", "core")
    }


def houses(key, f, spots, limit=170000):
    with np.load(CACHE / f"buildings_{key}.npz", allow_pickle=True) as d:
        geoms, height, bridge = shapely.from_wkb(d["wkb"]), d["height"], d["subtype"] == "transportation"
    guessed = ~np.isfinite(height)
    roofs = CACHE / f"roofs_{key}.npz"
    if roofs.exists():  # roofs.py measured the ones that were too tall or had no height
        with np.load(roofs) as d:
            height[d["index"]], guessed[d["index"]] = d["height"], ~d["measured"]
    parts = shapely.get_num_geometries(geoms)
    geoms = np.where(parts > 1, shapely.convex_hull(geoms), geoms)
    pts = f.xy(shapely.get_coordinates(geoms))
    geoms = shapely.set_coordinates(geoms, pts)
    c = shapely.centroid(geoms)
    x, y = shapely.get_x(c), shapely.get_y(c)
    area = shapely.area(geoms)
    ok = (np.abs(x) < f.half) & (np.abs(y) < f.half) & (area > 28)
    geoms, x, y, area, height, guessed, bridge = (a[ok] for a in (geoms, x, y, area, height, guessed, bridge))
    if key == "chicago":
        # The open data has no height for the closed hospital. Sale listings give about
        # 500,000 square feet, which over this footprint averages four floors.
        c = shapely.centroid(geoms)
        own = (np.hypot(shapely.get_x(c) - 64, shapely.get_y(c) + 51) < 25) & (area > 9000)
        assert own.sum() == 1
        height, guessed = np.where(own, 16.0, height), guessed & ~own
        # South Suburban's address is its entrance on the avenue, 250 m from the building.
        spots = np.vstack([spots, f.xy([[-87.697395, 41.566212]])])
    guess = np.where(area < 90, 3.2, np.where(area < 320, 5.6, 6.5))
    height = np.where(np.isfinite(height), height, guess).clip(2.6, 600)
    r = np.hypot(x, y)
    near = (r < f.core * 1.05) | (cKDTree(spots).query(np.c_[x, y])[0] < 300)
    # Away from the detailed middle and the hospitals, keep the buildings you could actually notice.
    score = np.log(area * height) - np.maximum(0, r - f.core) / 1600
    score = np.where(near & (area > 60), score + 100, score)
    order = np.argsort(-score, kind="stable")[:limit]
    geoms, x, y, area, height, guessed, bridge = (
        a[order] for a in (geoms, x, y, area, height, guessed, bridge)
    )
    # Mark the hospital's own buildings so the page can pick them out.
    tree = shapely.STRtree(shapely.points(spots))
    i, _ = tree.query_nearest(geoms, max_distance=70)
    hospital = np.zeros(len(geoms), bool)
    hospital[i] = area[i] > 1200
    if key == "chicago":  # nothing says the building across the street belongs to MetroSouth
        hospital &= (np.hypot(x, y) > 130) | (area > 9000)
    env = shapely.oriented_envelope(geoms)
    ring = shapely.get_coordinates(shapely.get_exterior_ring(env)).reshape(-1, 5, 2)
    e0, e1 = ring[:, 1] - ring[:, 0], ring[:, 2] - ring[:, 1]
    w, d = np.hypot(*e0.T), np.hypot(*e1.T)
    long = np.where((w >= d)[:, None], e0, e1)
    angle = np.arctan2(long[:, 1], long[:, 0]) % np.pi
    w, d = np.maximum(w, d), np.minimum(w, d)
    mid = ring[:, :4].mean(1)
    fill = area / np.maximum(w * d, 1)
    shaped = ((area > 700) & (fill < 0.86)) | ((height > 24) & (fill < 0.9))
    shaped &= shapely.get_num_coordinates(geoms) > 4
    # Shrink the box a little when the footprint does not fill it, so area stays right.
    k = np.sqrt(np.clip(fill, 0.55, 1))
    gable = (area < 330) & (height < 11) & (d < 14) & (w / np.maximum(d, 1) < 3.2)
    look = looks(key, geoms, area)
    # The map data lists bridge towers as buildings. They are the narrow, very tall transport shapes, and get no windows.
    bridge &= (height > 60) & (area < 700)
    look[bridge] = CONCRETE, BRIDGE, 0
    print(key, "bridge towers", int(bridge.sum()))
    box = np.zeros(
        len(x),
        dtype=[
            ("p", "<i2", 2),
            ("s", "<u2", 3),
            ("a", "u1"),
            ("kind", "u1"),
            ("look", "u1", 3),
            ("flag", "u1"),
        ],
    )
    box["p"] = np.round(mid / UNIT)
    box["s"] = np.round(np.c_[w * k, d * k, height] * 10).clip(1, 65000)
    box["a"] = np.round(angle / np.pi * 255)
    box["kind"] = np.where(gable, 1, 0)
    box["look"] = look
    box["flag"] = guessed + 2 * hospital
    shaped_i = np.where(shaped)[0][:14000]
    rings = []
    for i in shaped_i:
        g = shapely.simplify(geoms[i], 1.2)
        holes = [h for h in g.interiors if shapely.Polygon(h).area > 120]
        loops = [np.asarray(h.coords)[:-1] for h in [g.exterior, *holes]]
        head = [len(loops), int(height[i] * 10), *look[i].astype(int), int(hospital[i])]
        rings += [np.array(head, "<i2"), np.array([len(q) for q in loops], "<i2")]
        rings += [np.round(q / UNIT).astype("<i2").ravel() for q in loops]
    keep = np.ones(len(x), bool)
    keep[shaped_i] = False
    blob = np.concatenate(rings) if rings else np.zeros(0, "<i2")
    share = float(guessed.mean())
    print(key, keep.sum(), "boxes", len(shaped_i), "outlines, height guessed", share)
    return box[keep], blob, share


def trees(key, f, photo, ground, limit=60000):
    """Trees stand where the aerial photo shows canopy: dark and more green than red or blue."""
    img = photo["core"]
    n = img.shape[0]
    step = 2 * f.core / n
    r, g, b = img[..., 0], img[..., 1], img[..., 2]
    leaf = (g > r * 1.06) & (g > b * 1.08) & (g < 118) & (ground["core_free"] > 0)
    cell = max(1, round(8.5 / step))
    m = n // cell
    share = leaf[: m * cell, : m * cell].reshape(m, cell, m, cell).mean((1, 3))
    j, i = np.where(share > 0.55)
    rng = np.random.default_rng(7)
    x = (i + rng.random(len(i))) * cell * step - f.core
    y = f.core - (j + rng.random(len(j))) * cell * step
    order = np.argsort(np.hypot(x, y) + rng.random(len(x)) * 900)[:limit]
    x, y = x[order], y[order]
    out = np.zeros(len(x), dtype=[("p", "<i2", 2), ("s", "u1"), ("c", "u1", 3)])
    out["p"] = np.round(np.c_[x, y] / UNIT)
    out["s"] = rng.integers(60, 120, len(x))
    out["c"] = sample(img, f.core, x, y).clip(0, 255)
    return out


def rings(geoms, f):
    for g in geoms:
        for p in getattr(g, "geoms", [g]):
            if p.geom_type == "Polygon" and not p.is_empty:
                yield f.xy(p.exterior.coords), [f.xy(h.coords) for h in p.interiors]


def raster(geoms, f, half, n):
    image = Image.new("L", (n, n))
    draw = ImageDraw.Draw(image)
    put = lambda q: [  # noqa: E731
        ((x + half) / (2 * half) * n, (half - y) / (2 * half) * n) for x, y in q
    ]
    for outer, holes in rings(geoms, f):
        draw.polygon(put(outer), fill=255)
        for h in holes:
            draw.polygon(put(h), fill=0)
    return image


def water(key, f):
    with np.load(CACHE / f"water_{key}.npz", allow_pickle=True) as d:
        g = shapely.from_wkb(d["wkb"])
    g = g[np.isin(shapely.get_type_id(g), [3, 6])]
    box = shapely.box(*f.bounds(f.half * 1.02))
    return shapely.intersection(shapely.make_valid(g), box)


# Old survey townships cover the same ground as the towns people name.
TOWNSHIPS = {
    "Lake", "Hyde Park", "Thornton", "Bremen", "Worth", "Calumet", "Palos", "Orland",
    "Bloom", "Rich", "Stickney", "Lyons", "Lemont", "Lake Calumet", "Jefferson",
}  # fmt: skip


# What people call these areas. Community boards are local councils, and nobody lives in one.
AREAS = {
    "Manhattan Community Board 3": "Lower East Side",
    "Manhattan Community Board 4": "Chelsea and Hell's Kitchen",
    "Manhattan Community Board 5": "Midtown",
    "Manhattan Community Board 6": "Murray Hill and Gramercy",
    "Manhattan Community Board 7": "Upper West Side",
    "Manhattan Community Board 8": "Upper East Side",
    "Manhattan Community Board 9": "West Harlem",
    "Manhattan Community Board 10": "Central Harlem",
    "Manhattan Community Board 11": "East Harlem",
    "Brooklyn Community District 17": "East Flatbush",
    "Chelsea District": "Chelsea and Hell's Kitchen",
    "Cobble Hill Historic District": "Cobble Hill",
    "Five Points": "Chinatown",
    "Historic Palos": "",
    "Squaw Valley": "Yokuts Valley",  # renamed by the federal names board in 2023
}


def census_towns(state):
    """Names and outlines of a state's towns, from the Census."""
    path = CACHE / f"place_2025_{state}.zip"
    if not path.exists():
        urlretrieve(f"https://www2.census.gov/geo/tiger/TIGER2025/PLACE/tl_2025_{state}_place.zip", path)
    with shapefile.Reader(str(path)) as r:
        rows = list(r.iterShapeRecords(fields=["NAME"]))
    return [s.record["NAME"] for s in rows], shapely.make_valid([shape(s.shape) for s in rows])


def places(key, region, f):
    with np.load(CACHE / f"division_area_{key}.npz", allow_pickle=True) as d:
        g, rows = shapely.make_valid(shapely.from_wkb(d["wkb"])), d["rows"]
    rank = {"locality": 1, "macrohood": 2, "neighborhood": 3, "microhood": 4}
    keep = [
        i
        for i, r in enumerate(rows)
        if r[1] in rank
        and r[0]
        and r[2] == "land"
        and not (key == "chicago" and r[1] == "locality" and r[0] in TOWNSHIPS)
    ]
    pts = shapely.points([[t["lon"], t["lat"]] for t in region.tracts])
    tree = shapely.STRtree(g[keep])
    a, b = tree.query(pts, predicate="within")
    best = {}
    # Townships and villages overlap, so the smallest area that holds the point wins.
    size = shapely.area(g[keep])
    for t, k in sorted(zip(a, b, strict=True), key=lambda v: -size[v[1]]):
        r = rows[keep[k]]
        best.setdefault(t, {})[r[1]] = AREAS.get(str(r[0]), str(r[0]))
    # The map data has no outline for many small towns, and the Census does.
    left = [n for n in range(len(pts)) if "locality" not in best.get(n, {})]
    for state in {region.tracts[n]["id"][:2] for n in left}:
        names, outlines = census_towns(state)
        for i, k in shapely.STRtree(outlines).query(pts[left], predicate="within").T:
            best.setdefault(left[i], {})["locality"] = AREAS.get(names[k], names[k])
    # A neighborhood belongs to one town, also where a part of it lies outside the town's line.
    of = {h: p["locality"] for p in best.values() if "locality" in p and (h := p.get("neighborhood") or p.get("macrohood"))}
    for p in best.values():
        if town := of.get(p.get("neighborhood") or p.get("macrohood")):
            p.setdefault("locality", town)
    labels = []
    for i in keep:
        c = shapely.point_on_surface(g[i]) if not g[i].is_empty else None
        c = shapely.centroid(g[i]) if g[i].contains(shapely.centroid(g[i])) else c
        x, y = f.xy([c.x, c.y])
        if abs(x) < f.half * 0.97 and abs(y) < f.half * 0.97:
            size = shapely.area(g[i]) * 111.2**2 * f.scale
            labels.append(
                {
                    "name": str(rows[i][0]),
                    "kind": str(rows[i][1]),
                    "x": round(float(x)),
                    "y": round(float(y)),
                    "km2": round(float(size), 2),
                }
            )
    return best, sorted(labels, key=lambda v: -v["km2"])


def equity():
    """Households, the share without a car and the share without insurance, by census tract.

    The counts are in the repo, because the Census wants a key for its car table.
    """
    rows = json.loads((ROOT / "data" / "households.json").read_text())
    return {
        k: {"households": homes, "no_vehicle_share": none / homes if homes else None, "uninsured": None if bare is None else bare / 100}
        for k, (homes, none, bare) in rows.items()
    }


def main(key):
    f = Frame(key)
    (OUT / key).mkdir(parents=True, exist_ok=True)
    region = Region(key)
    hs = sites(key, region)
    dist = times(region, np.array([h["node"] for h in hs]))
    t4, i4 = nearest4(dist)
    sizes = {}
    clinics, clinic_minutes = [], []
    if key == "chicago":
        shut = next(i for i, h in enumerate(hs) if h["id"] == "metrosouth")
        clinics, clinic_minutes = candidates(region, f, t4, i4, shut)
    seg, more = roads(key, region, f, t4, i4, clinic_minutes)
    if len(clinics):
        sizes["clinics"] = write(key, "clinics", more.transpose(1, 0, 2))
    sizes["roads"] = write(key, "roads", seg)
    photo = photos(key)
    lakes = water(key, f)
    mask = raster(lakes, f, f.half, 2048)
    mask.save(OUT / key / "water.png", optimize=True)
    core_water = np.asarray(raster(lakes, f, f.core, photo["core"].shape[0]))
    spots = f.xy([[h["lon"], h["lat"]] for h in hs if h["counted"]])
    box, blob, guessed = houses(key, f, spots)
    sizes["boxes"] = write(key, "boxes", box)
    sizes["outlines"] = write(key, "outlines", blob)
    # Keep trees off roofs, water and roads.
    free = Image.fromarray(np.where(core_water > 0, 0, 255).astype(np.uint8))
    draw = ImageDraw.Draw(free)
    n = free.size[0]
    px = lambda v: (v + f.core) / (2 * f.core) * n  # noqa: E731
    m = 2 * f.core / n
    for s in seg[
        (np.abs(seg["p"][:, 0]) * UNIT < f.core + 200)
        & (np.abs(seg["p"][:, 1]) * UNIT < f.core + 200)
    ]:
        x0, y0, x1, y1 = s["p"].astype(float) * UNIT
        draw.line([px(x0), n - px(y0), px(x1), n - px(y1)], fill=0, width=round(11 / m))
    near = np.hypot(*(box["p"].astype(float) * UNIT).T) < f.core * 1.42
    for b in box[near]:
        x, y = b["p"].astype(float) * UNIT
        half = b["s"][:2] / 20 + 1.5
        a = b["a"] / 255 * np.pi
        u, v = np.array([np.cos(a), np.sin(a)]), np.array([-np.sin(a), np.cos(a)])
        q = [np.array([x, y]) + sx * half[0] * u + sy * half[1] * v
             for sx, sy in ((1, 1), (1, -1), (-1, -1), (-1, 1))]
        draw.polygon([(px(c[0]), n - px(c[1])) for c in q], fill=0)
    leaves = trees(key, f, photo, {"core_free": np.asarray(free)})
    sizes["trees"] = write(key, "trees", leaves)
    land = np.load(CACHE / f"terrain_{key}.npy")
    if key in ("sf", "nyc", "houston"):
        land = land.clip(0)  # the source also maps the sea floor
    base = float(np.percentile(land, 5))
    sizes["terrain"] = write(
        key, "terrain", np.round((land - base) * 10).clip(-2000, 32000).astype("<i2")
    )
    best, labels = places(key, region, f)
    eq = equity()
    xy = f.xy([[t["lon"], t["lat"]] for t in region.tracts])
    tracts = []
    for n, t in enumerate(region.tracts):
        e = eq.get(t["id"], {})
        p = best.get(n, {})
        tracts.append(
            [
                t["id"],
                t["pop"],
                *[round(float(v), 1) for v in xy[n]],
                *[None if not np.isfinite(v) else round(float(v), 2) for v in t4[:, t["node"]]],
                *[int(v) for v in i4[:, t["node"]]],
                # The city of San Francisco is a whole county, and Overture lists it as one.
                p.get("locality", "") or ("San Francisco" if t["id"].startswith("06075") else ""),
                p.get("neighborhood") or p.get("macrohood") or "",
                e.get("households"),
                e.get("no_vehicle_share"),
                e.get("uninsured"),
            ]
        )
    hx = f.xy([[h["lon"], h["lat"]] for h in hs])
    meta = {
        "key": key,
        "title": TITLES[key],
        "county": REGIONS[key][0],
        "lat": f.lat,
        "lon": f.lon,
        "half": f.half,
        "core": f.core,
        "unit": UNIT,
        "ground_m": round(base, 1),
        "guessed_heights": round(guessed, 3),
        "hospitals": [
            {
                "id": h["id"],
                "name": h["name"],
                "x": round(float(p[0]), 1),
                "y": round(float(p[1]), 1),
                "inside": bool(np.abs(p).max() < f.half * 0.98 and h["counted"]),
                **({"of": h["of"]} if h["of"] else {}),
            }
            for h, p in zip(hs, hx, strict=True)
        ],
        "tract_columns": [
            "id", "pop", "x", "y", "t1", "t2", "t3", "t4", "h1", "h2", "h3", "h4",
            "town", "area", "households", "no_vehicle", "uninsured",
        ],
        "tracts": tracts,
        "labels": labels,
        "counts": {
            "roads": len(seg), "boxes": len(box), "trees": len(leaves),
        },
    }  # fmt: skip
    if key == "chicago":
        meta["sites"] = clinics
        meta["routes"] = routes(region, f, hs)
        check = json.loads((ROOT / "backend" / "ride_check.json").read_text())
        meta["traffic"] = {
            "start": round(check["start_minutes"], 3),
            "slope": round(check["minutes_per_clear_minute"], 4),
            "trips": check["test_trips"],
            "error": round(check["usual_traffic_error_minutes"], 2),
            "within3": round(check["share_within_3_minutes"], 3),
        }
    (OUT / key / "city.json").write_text(json.dumps(meta, separators=(",", ":")))
    print(key, len(seg), "street pieces", len(leaves), "trees", {k: round(v / 1e6, 2) for k, v in sizes.items()}, flush=True)


def routes(region, f, hs):
    """The quickest road from the closed hospital to each one in the state's 2019 table."""
    named = {
        "Ingalls Memorial Hospital": 12,
        "Roseland Community Hospital": 14,
        "Little Company of Mary": 17,
        "Advocate Christ Medical Center": 20,
        "South Shore Hospital": 17,
        "Palos Hospital": 23,
        "Advocate South Suburban Hospital": 18,
        "Advocate Trinity Hospital": 16,
    }
    start = next(h["node"] for h in hs if h["id"] == "metrosouth")
    dist, back = dijkstra(
        region.graph, directed=False, indices=start, return_predecessors=True
    )
    pair = {}
    for a, b, m, tlid in region.edges:
        k = (min(int(a), int(b)), max(int(a), int(b)))
        if k not in pair or m < pair[k][0]:
            pair[k] = (m, int(tlid), int(a))
    shapes = {}
    want, paths = set(), {}
    for h in hs:
        if h["name"] in named:
            n, path = h["node"], []
            while n != start:
                q = int(back[n])
                m, tlid, first = pair[(min(n, q), max(n, q))]
                path.append((tlid, first != q))
                want.add(tlid)
                n = q
            paths[h["name"]] = (h, path[::-1])
    with shapefile.Reader("17031.zip", encodingErrors="replace") as reader:
        for i, r in enumerate(reader.iterRecords(fields=["TLID"])):
            if int(r["TLID"]) in want:
                shapes[int(r["TLID"])] = f.xy(reader.shape(i).points)
    out = []
    for name, (h, path) in paths.items():
        line = np.vstack([shapes[t][::-1] if flip else shapes[t] for t, flip in path])
        line = shapely.get_coordinates(shapely.simplify(shapely.linestrings(line), 3))
        out.append(
            {
                "to": h["id"],
                "name": name,
                "state_minutes": named[name],
                "clear_minutes": round(float(dist[h["node"]]), 1),
                "line": [[round(float(v)) for v in q] for q in line],
            }
        )
    return sorted(out, key=lambda v: v["state_minutes"])


def candidates(region, f, t4, i4, shut):
    """Existing community health centers near Blue Island, most useful first.

    Returns their drive times to every tract, plus street-level times for the top five.
    """
    rows, seen = [], set()
    for c in centers(region):
        x, y = f.xy([c["lon"], c["lat"]])
        if np.hypot(x, y) > 9000 or c["node"] in seen:
            continue
        seen.add(c["node"])
        rows.append({**c, "x": round(float(x), 1), "y": round(float(y), 1)})
    every = times(region, np.array([c["node"] for c in rows]))
    t = every[:, region.nodes]
    lost = i4[0, region.nodes] == shut
    before, after = t4[0, region.nodes][lost], t4[1, region.nodes][lost]
    back = (after - np.clip(t[:, lost], before, after)) @ region.pop[lost]
    order = np.argsort(-back, kind="stable")
    found = [
        {
            "id": rows[k]["id"],
            "name": pretty(rows[k]["name"]),
            "x": rows[k]["x"],
            "y": rows[k]["y"],
            "minutes": [round(float(v), 2) if np.isfinite(v) else None for v in t[k]],
        }
        for k in order
    ]
    return found, [every[k] for k in order[:5]]


if __name__ == "__main__":
    for city in sys.argv[1:] or VIEWS:
        main(city)
