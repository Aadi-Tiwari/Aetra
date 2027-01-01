"""Emergency departments from the New York and California state lists.

The federal list gives several campuses one number and is slow to drop closed hospitals.
These two states publish every site that is certified to run an emergency department.
"""

import json
from pathlib import Path
from urllib.parse import quote
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "state_hospitals.json"
NY = "https://health.data.ny.gov/resource/"
CA = (
    "https://data.chhs.ca.gov/api/3/action/datastore_search?limit=500"
    "&resource_id=641c5557-7d65-4379-8fea-6b7dedbda40b&filters="
)
# Each map's own counties, then the neighbors across its line.
NEW_YORK = ["Bronx", "Kings", "New York", "Queens", "Richmond", "Nassau", "Westchester"]
CALIFORNIA = {
    "sf": ["San Francisco", "San Mateo"],
    "fresno": ["Fresno", "Kings", "Madera", "Merced", "Tulare"],
}
# The state has no point for South Nassau, and puts the other three 200 to 500 m from the building.
# These are from OpenStreetMap and the federal list.
POINTS = {
    "513": (40.688506, -73.630922),  # Mercy Hospital
    "527": (40.6518227, -73.6306909),  # Mount Sinai South Nassau
    "541": (40.777381, -73.7019214),  # North Shore University Hospital
    "563": (40.8047547, -73.6705897),  # St. Francis Hospital
}


def get(url):
    with urlopen(Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=60) as r:
        return r.read()


def new_york():
    names = ",".join(f"'{c}'" for c in NEW_YORK)
    rows = json.loads(
        get(
            NY
            + "2g9y-7kqm.json?$limit=5000&$where="
            + quote(f"attribute_value='Emergency Department' AND county in({names})")
        )
    )
    ids = sorted({r["fac_id"] for r in rows})
    where = quote("fac_id in(" + ",".join(f"'{i}'" for i in ids) + ")")
    places = json.loads(get(NY + f"vn5v-hh5r.json?$limit=500&$where={where}"))
    # The state gives no coordinates for a few. The federal list has them for Wyckoff Heights.
    federal = json.loads((ROOT / "backend" / "hospitals.json").read_text())["records"]
    points = {
        h["name"].casefold(): h["point"]
        for h in federal
        if h["state"] == "NY" and h["precision"] != "zip"
    }
    out = []
    for p in places:
        name = p["facility_name"]
        if p["fac_id"] in POINTS:
            lat, lon = POINTS[p["fac_id"]]
        elif p.get("latitude"):
            lat, lon = p["latitude"], p["longitude"]
        elif name.casefold() in points:
            lat, lon = points[name.casefold()]
        else:
            print("left out, no coordinates:", name, p.get("facility_city") or p.get("city"))
            continue
        row = {
            "id": "ny" + p["fac_id"],
            "name": name,
            "lat": float(lat),
            "lon": float(lon),
            "region": "nyc",
        }
        # Part of a hospital at another address, so it closes together with that hospital.
        if p["description"] == "Off-Campus Emergency Department":
            row["of"] = "ny" + p["main_site_facid"]
        out.append(row)
    return out


def california():
    out = []
    for county, region in ((c, key) for key, names in CALIFORNIA.items() for c in names):
        rows = json.loads(get(CA + quote(json.dumps({"COUNTY_NAME": county}))))
        for r in rows["result"]["records"]:
            level = r["ER_SERVICE_LEVEL_DESC"] or ""
            if not level.startswith("Emergency") or r["FACILITY_STATUS_DESC"] != "Open":
                continue
            out.append(
                {
                    "id": f"ca{r['OSHPD_ID']}",
                    "name": r["FACILITY_NAME"],
                    "lat": float(r["LATITUDE"]),
                    "lon": float(r["LONGITUDE"]),
                    "region": region,
                }
            )
    return out


if __name__ == "__main__":
    found = list({h["id"]: h for h in new_york() + california()}.values())
    OUT.write_text(json.dumps(found, indent=1))
    for h in sorted(found, key=lambda v: v["region"]):
        print(h["region"], h["id"], h["name"], h["lat"], h["lon"])
