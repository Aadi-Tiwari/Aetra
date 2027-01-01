"""Street-level places for emergency hospitals that the federal list misses, or places by ZIP code only.

Uses the free US Census geocoder, and OpenStreetMap where that has no match.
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

# Several campuses can share one Medicare number, and the federal file shows only the first. All of these
# had a state license and an emergency room that is open day and night in December 2026. Points are from
# OpenStreetMap. Homer Glen, Plainfield, Grayslake, Bayonne and Union are emergency centers without beds.
CAMPUSES = {
    "chicago": [
        ("glenbrook", "Glenbrook Hospital", 42.0926205, -87.8526735),
        ("skokie", "Skokie Hospital", 42.0559831, -87.7421705),
        ("highland-park", "Highland Park Hospital", 42.190453, -87.808149),
        ("homer-glen", "Silver Cross Homer Glen Emergency Care", 41.628729, -87.929124),
        ("plainfield", "Edward Plainfield Emergency Center", 41.652774, -88.217417),
        ("huntley", "Northwestern Medicine Huntley Hospital", 42.17816, -88.399777),
        ("grayslake", "Northwestern Medicine Grayslake Emergency Center", 42.337426, -88.011273),
        ("woodstock", "Northwestern Medicine Woodstock Hospital", 42.275525, -88.400862),
        ("southlake", "Methodist Hospitals Southlake Campus", 41.45825, -87.3315),
    ],
    "houston": [
        ("lbj", "Lyndon B. Johnson Hospital", 29.8116507, -95.3130613),
        ("mh-southwest", "Memorial Hermann Southwest Hospital", 29.6938465, -95.5224822),
        ("mh-southeast", "Memorial Hermann Southeast Hospital", 29.5828183, -95.2073307),
        ("mh-cypress", "Memorial Hermann Cypress Hospital", 29.9868588, -95.7325558),
        ("mh-pearland", "Memorial Hermann Pearland Hospital", 29.56369, -95.38883),
        ("mh-woodlands", "Memorial Hermann The Woodlands Medical Center", 30.17407, -95.45437),
        ("hca-north-cypress", "HCA Houston Healthcare North Cypress", 29.9266589, -95.6316425),
        ("hca-mainland", "HCA Houston Healthcare Mainland", 29.3941, -94.98591),
        ("mcnair", "Baylor St. Luke's McNair Campus", 29.69871, -95.3944),
        ("independence-heights", "Independence Heights Hospital", 29.84795, -95.408471),
        ("river-oaks", "River Oaks Hospital & Clinics", 29.731067, -95.4450385),
        ("utmb-clear-lake", "UTMB Health Clear Lake Campus", 29.544993, -95.125694),
        ("utmb-league-city", "UTMB Health League City Campus", 29.48092, -95.09856),
        ("utmb-angleton", "UTMB Health Angleton Danbury Campus", 29.1839, -95.40538),
        ("oakbend-williams-way", "OakBend Medical Center Williams Way", 29.55513, -95.71391),
    ],
    "nyc": [
        ("rwj-bayonne", "RWJBarnabas Health at Bayonne", 40.665071, -74.1174205),
        ("old-bridge", "Hackensack Meridian Old Bridge Medical Center", 40.382917, -74.323861),
        ("overlook-union", "Overlook Emergency Services in Union", 40.674722, -74.265682),
    ],
}

# The Census geocoder has no match for these, so their points come from OpenStreetMap
# (ODbL). Palos is the centre of its hospital building in the Overture footprint data.
# Franciscan Health Crown Point moved, and the federal list still has the old place. It also says that the
# hospitals in Bayonne (310025) and Hoboken (310040) have no emergency room, but both do.
MANUAL = {
    "140062": ("chicago", 41.66909, -87.81287),
    "140308": ("chicago", 42.217031, -88.285065),
    "150126": ("chicago", 41.387867, -87.323199),
    "150195": ("chicago", 41.4211529, -87.324398),
    "450617": ("houston", 29.5410145, -95.1278911),
    "450820": ("houston", 29.5896185, -95.6303337),
    "670122": ("houston", 30.2055971, -95.4520960),
    "670342": ("houston", 29.9621086, -95.6825207),
    "310012": ("nyc", 40.9647142, -74.071543),
    "310025": ("nyc", 40.668126, -74.112626),
    "310038": ("nyc", 40.495298, -74.449511),
    "310040": ("nyc", 40.741356, -74.03401),
    "310054": ("nyc", 40.811473, -74.203738),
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
        {"id": i, "name": name, "region": region, "lat": lat, "lon": lon, "matched": "manual"}
        for region, campuses in CAMPUSES.items()
        for i, name, lat, lon in campuses
    ]
    OUT.write_text(json.dumps(rows, indent=1))
    for r in rows:
        print(r["id"], r["name"], "|", r.get("matched") or "NO MATCH")


if __name__ == "__main__":
    main()
