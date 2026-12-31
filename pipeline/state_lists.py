"""Emergency departments from the New York and California state lists.

The federal list gives several campuses one number and is slow to drop closed hospitals.
These two states publish every site that is certified to run an emergency department.
"""

import json
from pathlib import Path
from urllib.parse import quote
from urllib.request import Request, urlopen

OUT = Path(__file__).resolve().parent.parent / "data" / "state_hospitals.json"
NY = "https://health.data.ny.gov/resource/"
CA = (
    "https://data.chhs.ca.gov/api/3/action/datastore_search?limit=500"
    "&resource_id=641c5557-7d65-4379-8fea-6b7dedbda40b&filters="
)
COUNTIES = ["Bronx", "Kings", "New York", "Queens", "Richmond"]


def get(url):
    with urlopen(Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=60) as r:
        return r.read()


def new_york():
    names = ",".join(f"'{c}'" for c in COUNTIES)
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
    return [
        {
            "id": "ny" + p["fac_id"],
            "name": p["facility_name"],
            "lat": float(p["latitude"]),
            "lon": float(p["longitude"]),
            "region": "nyc",
        }
        for p in places
        if p.get("latitude")
    ]


def california():
    out = []
    for county, region in (("San Francisco", "sf"), ("Fresno", "fresno")):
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
