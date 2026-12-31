"""What public records say about each building: its wall, its use and the year it was built.

Cook County, New York City and San Francisco publish one row per lot, free and without a key.
Houston and Fresno have no such file here, so their walls stay a guess.
Run: uv run --frozen --group geo python ../pipeline/records.py <city>
"""

import csv
import io
import os
import sys
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

import numpy as np
import shapely
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parent.parent
os.chdir(ROOT / "backend")
from frame import Frame  # noqa: E402

CACHE = ROOT / "backend" / "geo_cache"
COOK = "https://datacatalog.cookcountyil.gov/resource/"
# The shader in web/src/world/facades.ts counts them in the same order. 0 means not known.
BOARDS, HALF_BRICK, BRICK, STUCCO, CONCRETE = range(1, 6)
HOME, FLATS, SHOP, OFFICE, FACTORY, PUBLIC, GARAGE, MIXED, BRIDGE = range(1, 10)
COOK_WALL = {"Frame": BOARDS, "Frame + Masonry": HALF_BRICK, "Masonry": BRICK, "Stucco": STUCCO}
NYC_USE = {"1": HOME, "2": FLATS, "3": FLATS, "4": MIXED, "5": OFFICE, "6": FACTORY, "7": FACTORY, "8": PUBLIC}
SF_USE = {
    "Single Family Residential": HOME,
    "Multi-Family Residential": FLATS,
    "Miscellaneous/Mixed-Use": MIXED,
    "Commercial Retail": SHOP,
    "Commercial Misc": SHOP,
    "Commercial Office": OFFICE,
    "Commercial Hotel": FLATS,
    "Industrial": FACTORY,
    "Government": PUBLIC,
}
# Wood frames say nothing about the surface: in San Francisco they carry boards or stucco.
SF_WALL = {"B": CONCRETE, "C": BRICK}


def rows(url, **query):
    ask = urlencode({f"${k}": v for k, v in query.items()} | {"$limit": 2_000_000})
    with urlopen(Request(f"{url}.csv?{ask}", headers={"User-Agent": "map-check/1.0"}), timeout=300) as r:
        yield from csv.DictReader(io.TextIOWrapper(r, "utf8"))


def number(text):
    return int(float(text)) if text else 0


def cook_use(code):
    """The county's class codes: 2 is homes, 3 is flats, 5 to 8 are business, EX pays no tax."""
    if code == "EX":
        return PUBLIC
    if code in ("212", "318"):
        return MIXED
    if code in ("211", "299") or code[0] in "39":
        return FLATS
    if code[0] == "2":
        return HOME
    if code[1:] in ("50", "63", "80", "81", "83", "87", "89", "93") or code[0] == "6":
        return FACTORY
    if code[1:] in ("91", "28"):
        return OFFICE
    return SHOP if code[0] in "578" else 0


def chicago(west, south, east, north):
    box = f"lat between {south} and {north} and lon between {west} and {east}"
    walls = {}
    for r in rows(COOK + "x54s-btds", select="pin,char_ext_wall,char_yrblt", where="year=2026"):
        walls.setdefault(r["pin"], (COOK_WALL.get(r["char_ext_wall"], 0), number(r["char_yrblt"])))
    for r in rows(COOK + "pabr-t5kh", select="pin,class,lon,lat", where=box):
        if r["class"] not in ("100", "190", "241", "RR"):  # empty land and railways
            yield float(r["lon"]), float(r["lat"]), *(walls.get(r["pin"], (0, 0))), cook_use(r["class"])


def nyc(west, south, east, north):
    box = f"latitude between {south} and {north} and longitude between {west} and {east}"
    for r in rows("https://data.cityofnewyork.us/resource/64uk-42ks", select="longitude,latitude,landuse,bldgclass,yearbuilt", where=box):
        use = SHOP if r["bldgclass"][:1] == "K" else NYC_USE.get(r["landuse"], 0)
        yield float(r["longitude"]), float(r["latitude"]), 0, number(r["yearbuilt"]), use


def sf(west, south, east, north):
    box = f"closed_roll_year='2025' and within_box(the_geom, {north}, {west}, {south}, {east})"
    for r in rows("https://data.sf.gov/resource/wv5m-vpq2", select="the_geom,construction_type,use_definition,year_property_built", where=box):
        lon, lat = r["the_geom"].removeprefix("POINT (").removesuffix(")").split()
        yield float(lon), float(lat), SF_WALL.get(r["construction_type"], 0), number(r["year_property_built"]), SF_USE.get(r["use_definition"], 0)


SOURCES = {"chicago": chicago, "nyc": nyc, "sf": sf}


def looks(key, geoms, area):
    """Wall, use and age of every building. A garage is the small building behind a bigger one on the same lot."""
    out = np.zeros((len(geoms), 3), np.uint8)
    path = CACHE / f"records_{key}.npz"
    if not path.exists():
        return out
    with np.load(path) as d:
        at, facts = d["at"], d["facts"]
    tree = shapely.STRtree(shapely.points(at))
    building, lot = tree.query_nearest(geoms, max_distance=22, all_matches=False)
    out[building] = facts[lot]
    owner = np.full(len(geoms), -1)
    owner[building] = lot
    biggest = np.zeros(len(at))
    np.maximum.at(biggest, lot, area[building])
    shed = (owner >= 0) & (area < 75) & (area < 0.75 * biggest[owner]) & np.isin(out[:, 1], (HOME, FLATS, MIXED))
    out[shed, 1] = GARAGE
    out[shed & (out[:, 0] != BRICK), 0] = BOARDS
    return out


if __name__ == "__main__":
    key = sys.argv[1]
    frame = Frame(key)
    table = np.array(list(SOURCES[key](*frame.bounds())), float)
    # Flats share one point. The first row with a known wall speaks for all of them.
    table = table[np.lexsort((table[:, 3] == 0, table[:, 2] == 0))]
    at = frame.xy(table[:, :2])
    first = np.unique(np.round(at), axis=0, return_index=True)[1]
    at, wall, year, use = at[first], *table[first, 2:].T
    age = np.where(year > 1799, year - 1799, 0).clip(0, 255)
    np.savez_compressed(CACHE / f"records_{key}.npz", at=at, facts=np.c_[wall, use, age].astype(np.uint8))
    print(key, len(at), "lots, wall known", round(float((wall > 0).mean()), 3), "year known", round(float((age > 0).mean()), 3))
    print("lots within 30 m of another", round(float((cKDTree(at).query(at, 2)[0][:, 1] < 30).mean()), 2))
