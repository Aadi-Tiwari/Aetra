import csv
import itertools
import json
import math
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import shapefile
from scipy.spatial import cKDTree

REGIONS = {
    "sf": ("San Francisco County", ["06075"]),
    "chicago": ("Cook County", ["17031"]),
    "houston": ("Harris County", ["48201"]),
    "fresno": ("Fresno County", ["06019"]),
    "nyc": ("New York City", ["36005", "36047", "36061", "36081", "36085"]),
}
SPEED = {"S1100": 85, "S1200": 50, "S1400": 30, "S1630": 35}


def download(path, url):
    if not path.exists():
        tmp = path.with_suffix(".part")
        urllib.request.urlretrieve("https://www2.census.gov/geo/" + url, tmp)
        tmp.replace(path)


def build(key):
    name, counties = REGIONS[key]
    state = counties[0][:2]
    file = Path(state + ".csv")
    download(file, f"docs/reference/cenpop2020/tract/CenPop2020_Mean_TR{state}.txt")
    tracts = []
    with file.open(encoding="utf-8-sig") as f:
        for r in csv.DictReader(f):
            county = state + r["COUNTYFP"]
            if county in counties and int(r["POPULATION"]):
                tracts.append(
                    {
                        "id": county + r["TRACTCE"],
                        "pop": int(r["POPULATION"]),
                        "lat": float(r["LATITUDE"]),
                        "lon": float(r["LONGITUDE"]),
                    }
                )
    scale = 111.2 * math.cos(math.radians(np.mean([t["lat"] for t in tracts])))

    def xy(lat, lon):
        return lon * scale, lat * 111.2

    nodes = {}
    coords = []
    edges = []
    streets = {}
    for county in counties:
        path = Path(county + ".zip")
        download(path, f"tiger/TIGER2025/EDGES/tl_2025_{county}_edges.zip")
        with shapefile.Reader(str(path), encodingErrors="replace") as reader:
            for item in reader.iterShapeRecords():
                r = item.record
                if r.MTFCC not in SPEED:
                    continue
                pts = item.shape.points
                ends = []
                for nid, point in [(r.TNIDF, pts[0]), (r.TNIDT, pts[-1])]:
                    if nid not in nodes:
                        nodes[nid] = len(coords)
                        coords.append(point)
                    ends.append(nodes[nid])
                length = sum(
                    math.hypot((x - u) * scale, (y - v) * 111.2)
                    for (x, y), (u, v) in itertools.pairwise(pts)
                )
                if length and ends[0] != ends[1]:
                    edges.append([*ends, length * 60 / SPEED[r.MTFCC], r.TLID])
                    if r.FULLNAME:
                        streets[str(r.TLID)] = r.FULLNAME
    tree = cKDTree([xy(y, x) for x, y in coords])

    def snap(t):
        km, node = tree.query(xy(t["lat"], t["lon"]))
        t.update(node=int(node), snap_km=round(km, 4))

    for t in tracts:
        snap(t)
    hospitals = []
    for h in json.loads(Path("hospitals.json").read_text())["records"]:
        if (
            h["emergency"] != "Yes"
            or h["kind"]
            not in (
                "Acute Care Hospitals",
                "Critical Access Hospitals",
                "Rural Emergency Hospital",
            )
            or h["precision"] == "zip"
            or not h["point"]
        ):
            continue
        t = {
            "id": h["id"],
            "name": h["name"],
            "lat": h["point"][0],
            "lon": h["point"][1],
            "precision": h["precision"],
        }
        snap(t)
        if t["snap_km"] <= 1:
            hospitals.append(t)
    assert hospitals and tracts and edges
    np.savez_compressed(
        key + ".npz",
        edges=np.array(edges),
        coords=np.array(coords),
        meta=json.dumps(
            {
                "region": name,
                "tracts": tracts,
                "hospitals": hospitals,
                "streets": streets,
            }
        ),
    )
    print(key, len(edges), len(tracts), len(hospitals), flush=True)


if __name__ == "__main__":
    download(Path("06.csv"), "docs/reference/cenpop2020/tract/CenPop2020_Mean_TR06.txt")
    with ThreadPoolExecutor(3) as pool:
        list(pool.map(build, REGIONS))
