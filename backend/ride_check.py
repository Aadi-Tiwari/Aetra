"""Compare modeled drive times with real Chicago rideshare trips on the Far South Side.

The earlier taxi check is dominated by downtown and airport trips. This one keeps only
trips that start and end in the community areas closest to Blue Island.
"""

import json
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

import numpy as np

from engine import Region
from travel_check import paired

URL = "https://data.cityofchicago.org/resource/6dvr-xwnh.json"
SOURCE = "https://data.cityofchicago.org/Transportation/Transportation-Network-Providers-Trips-2025-/6dvr-xwnh"
AREAS = [44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 70, 71, 72, 73, 74, 75]
MIN_TRIPS = 5
FIT, TEST = ["2026-01-05", "2026-01-12"], ["2026-02-02", "2026-02-09"]


def day(start):
    """One day of grouped trips. Small queries keep the public server responsive."""
    path = Path(f"data_local/rides-{start}.json")
    if path.exists():
        return json.loads(path.read_text())
    cols = ",".join(
        f"{side}_centroid_{axis}"
        for side in ("pickup", "dropoff")
        for axis in ("longitude", "latitude")
    )
    areas = ",".join(f"'{a}'" for a in AREAS)
    query = {
        "$select": cols + ",sum(trip_seconds) as total,count(*) as trips",
        "$where": f"trip_start_timestamp between '{start}T00:00:00' and '{start}T23:59:59'"
        f" AND pickup_community_area in({areas}) AND dropoff_community_area in({areas})"
        " AND pickup_census_tract is not null AND dropoff_census_tract is not null"
        " AND pickup_census_tract != dropoff_census_tract AND trip_seconds between 60 and 7200",
        "$group": cols,
        "$limit": 50000,
    }
    for attempt in range(3):
        try:
            with urlopen(URL + "?" + urlencode(query), timeout=50) as f:
                rows = json.load(f)
            break
        except OSError:
            if attempt == 2:
                raise
    path.parent.mkdir(exist_ok=True)
    path.write_text(json.dumps(rows))
    return rows


def download(starts):
    days = [
        str(date.fromisoformat(s) + timedelta(days=i)) for s in starts for i in range(7)
    ]
    pairs = {}
    with ThreadPoolExecutor(7) as pool:
        for rows in pool.map(day, days):
            for row in rows:
                key = tuple(
                    row.get(f"{side}_centroid_{axis}")
                    for side in ("pickup", "dropoff")
                    for axis in ("longitude", "latitude")
                )
                if None in key:
                    continue
                total, trips = pairs.get(key, (0, 0))
                pairs[key] = (total + float(row["total"]), trips + int(row["trips"]))
    names = [
        f"{side}_centroid_{axis}"
        for side in ("pickup", "dropoff")
        for axis in ("longitude", "latitude")
    ]
    return [
        {**dict(zip(names, key, strict=True)), "seconds": total / trips, "trips": trips}
        for key, (total, trips) in sorted(pairs.items())
        if trips >= MIN_TRIPS
    ]


def main():
    r = Region("chicago")
    fit, test = download(FIT), download(TEST)
    x, y, fit_trips = paired(r, fit)
    u, v, test_trips = paired(r, test)
    # A straight line fits better than one multiplier: every trip pays a few minutes for
    # lights, turns and pulling over, however short it is.
    slope, start = (float(k) for k in np.polyfit(x, y, 1))
    usual = start + slope * u
    report = {
        "source": SOURCE,
        "community_areas": AREAS,
        "fit_weeks": FIT,
        "test_weeks": TEST,
        "fit_pairs": len(x),
        "fit_trips": fit_trips,
        "test_pairs": len(u),
        "test_trips": test_trips,
        "start_minutes": start,
        "minutes_per_clear_minute": slope,
        "mean_observed_minutes": float(v.mean()),
        "clear_road_error_minutes": float(np.abs(u - v).mean()),
        "usual_traffic_error_minutes": float(np.abs(usual - v).mean()),
        "usual_traffic_bias_minutes": float((usual - v).mean()),
        "share_within_3_minutes": float((np.abs(usual - v) <= 3).mean()),
    }
    Path("ride_check.json").write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
