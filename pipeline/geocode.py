"""Find street-level coordinates for hospitals that only had a ZIP-code location.

The first version of Aetra dropped these hospitals. Uses the free US Census geocoder.
"""

import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

ROOT = Path(__file__).parent.parent
OUT = ROOT / "data" / "extra_hospitals.json"
API = "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?"
# Hospitals that were open in 2019 and are named in the state's MetroSouth report,
# but are not separate records in the November 2026 CMS file.
HISTORIC = [
    {
        "id": "metrosouth",
        "name": "METROSOUTH MEDICAL CENTER",
        "address": "12935 S GREGORY ST",
        "city": "BLUE ISLAND",
        "state": "IL",
        "zip": "60406",
        "region": "chicago",
    },
    {
        "id": "south-suburban",
        "name": "ADVOCATE SOUTH SUBURBAN HOSPITAL",
        "address": "17800 S KEDZIE AVE",
        "city": "HAZEL CREST",
        "state": "IL",
        "zip": "60429",
        "region": "chicago",
    },
]

# Medicare gives several Houston campuses one shared number, so the federal file only shows
# the first. These five are on the Texas list of designated trauma hospitals
# (dshs.texas.gov, Texas trauma facilities, December 2026). Points are from OpenStreetMap.
CAMPUSES = [
    ("lbj", "LYNDON B. JOHNSON HOSPITAL", 29.8116507, -95.3130613),
    ("mh-southwest", "MEMORIAL HERMANN SOUTHWEST HOSPITAL", 29.6938465, -95.5224822),
    ("mh-southeast", "MEMORIAL HERMANN SOUTHEAST HOSPITAL", 29.5828183, -95.2073307),
    ("mh-cypress", "MEMORIAL HERMANN CYPRESS HOSPITAL", 29.9868588, -95.7325558),
    ("hca-north-cypress", "HCA HOUSTON HEALTHCARE NORTH CYPRESS", 29.9266589, -95.6316425),
]

# The Census geocoder has no match for these, so their points come from OpenStreetMap
# (ODbL). Palos is the centre of its hospital building in the Overture footprint data.
MANUAL = {
    "140062": ("chicago", 41.66909, -87.81287),
    "450617": ("houston", 29.5410145, -95.1278911),
    "450820": ("houston", 29.5896185, -95.6303337),
    "670122": ("houston", 30.2055971, -95.4520960),
    "670342": ("houston", 29.9621086, -95.6825207),
}


def locate(h):
    if h["id"] in MANUAL:
        region, lat, lon = MANUAL[h["id"]]
        return {**h, "region": region, "lat": lat, "lon": lon, "matched": "manual"}
    address = f"{h['address']}, {h['city']}, {h['state']} {h['zip']}"
    query = urlencode(
        {"address": address, "benchmark": "Public_AR_Current", "format": "json"}
    )
    with urlopen(API + query, timeout=40) as f:
        found = json.load(f)["result"]["addressMatches"]
    if not found:
        return {**h, "lat": None, "lon": None}
    c = found[0]["coordinates"]
    return {**h, "lat": c["y"], "lon": c["x"], "matched": found[0]["matchedAddress"]}


def main():
    records = json.loads((ROOT / "backend" / "hospitals.json").read_text())["records"]
    todo = [
        {k: h[k] for k in ("id", "name", "address", "city", "state", "zip")}
        for h in records
        if h["id"] in MANUAL
    ]
    with ThreadPoolExecutor(4) as pool:
        rows = list(pool.map(locate, HISTORIC + todo))
    rows += [
        {"id": i, "name": name, "region": "houston", "lat": lat, "lon": lon, "matched": "manual"}
        for i, name, lat, lon in CAMPUSES
    ]
    OUT.write_text(json.dumps(rows, indent=1))
    for r in rows:
        print(r["id"], r["name"], "|", r.get("matched") or "NO MATCH")


if __name__ == "__main__":
    main()
