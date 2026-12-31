"""Add the CDC's health estimates to every census tract in the finished map files.

CDC PLACES gives the share of adults with each illness, worked out from a national survey. Run after build.py:
uv run --no-project python ../pipeline/health.py
"""

import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

DATA = Path(__file__).resolve().parent.parent / "web" / "public" / "data"
API = "https://data.cdc.gov/resource/cwsq-ngmh.json?"  # census tracts, 2025 release
# Adults who have heart disease, have had a stroke, have asthma now, or missed trips for lack of a ride.
MEASURES = {"heart": "CHD", "stroke": "STROKE", "asthma": "CASTHMA", "no_ride": "LACKTRPT"}


def county(fips):
    names = ",".join(f"'{m}'" for m in MEASURES.values())
    query = {
        "$select": "locationid,measureid,data_value,totalpop18plus",
        "$where": f"countyfips='{fips}' and measureid in({names})",
        "$limit": 50000,
    }
    request = Request(API + urlencode(query), headers={"User-Agent": "map-check/1.0"})
    with urlopen(request, timeout=60) as answer:
        return json.load(answer)


def main():
    files = {p.parent.name: p for p in DATA.glob("*/city.json")}
    cities = {k: json.loads(p.read_text()) for k, p in files.items()}
    counties = sorted({t[0][:5] for c in cities.values() for t in c["tracts"]})
    found = {}
    with ThreadPoolExecutor(4) as pool:
        for rows in pool.map(county, counties):
            for r in rows:
                adults = int(r["totalpop18plus"].replace(",", ""))
                found.setdefault(r["locationid"], {})[r["measureid"]] = round(adults * float(r["data_value"]) / 100)
    for key, city in cities.items():
        old = [c for c in city["tract_columns"] if c not in MEASURES]
        for t in city["tracts"]:
            here = found.get(t[0], {})
            t[len(old):] = [here.get(m) for m in MEASURES.values()]
        city["tract_columns"] = old + list(MEASURES)
        files[key].write_text(json.dumps(city, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
        missing = sum(t[len(old)] is None for t in city["tracts"])
        print(f"{key}: {len(city['tracts'])} tracts, {missing} without an estimate")


if __name__ == "__main__":
    main()
