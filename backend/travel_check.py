"""Check modeled passenger travel against public aggregate Chicago taxi records."""

import json
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

import numpy as np
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree

from engine import Region

URL = "https://data.cityofchicago.org/resource/ajtu-isnz.json"


def download(start):
    path = Path(f"taxi-{start}.json")
    if not path.exists():
        cols = "pickup_centroid_longitude,pickup_centroid_latitude,dropoff_centroid_longitude,dropoff_centroid_latitude"
        end = date.fromisoformat(start) + timedelta(days=7)
        q = {
            "$select": cols + ",avg(trip_seconds) as seconds,count(*) as trips",
            "$where": f"trip_start_timestamp >= '{start}T00:00:00' AND trip_start_timestamp < '{end}T00:00:00' AND pickup_census_tract is not null AND dropoff_census_tract is not null AND trip_seconds between 60 and 7200 AND pickup_census_tract != dropoff_census_tract",
            "$group": cols,
            "$having": "count(*)>=10",
            "$order": "trips DESC," + cols,
            "$limit": 300,
        }
        with urlopen(URL + "?" + urlencode(q), timeout=120) as f:
            rows = json.load(f)
        if not rows:
            raise ValueError("No taxi trip pairs")
        path.write_text(json.dumps(rows))
    return json.loads(path.read_text())


def paired(r, records):
    records = [
        row
        for row in records
        if all(
            row.get(side + "_centroid_" + axis)
            for side in ("pickup", "dropoff")
            for axis in ("longitude", "latitude")
        )
    ]
    scale = np.array([82.9, 111.2])
    coords = np.array(
        [
            [
                float(row[side + "_centroid_" + axis])
                for axis in ["longitude", "latitude"]
            ]
            for row in records
            for side in ["pickup", "dropoff"]
        ]
    )
    from scipy.sparse.csgraph import connected_components

    _, labels = connected_components(r.graph, directed=r.directed, connection="strong")
    linked = np.flatnonzero(labels == np.bincount(labels).argmax())
    distance, index = cKDTree(r.coords[linked] * scale).query(coords * scale)
    nodes = linked[index]
    origin, target = nodes.reshape(-1, 2).T
    modeled = np.full(len(records), np.inf)
    for node in np.unique(target):
        mask = target == node
        modeled[mask] = dijkstra(r.graph, directed=r.directed, indices=node)[
            origin[mask]
        ]
    valid = np.isfinite(modeled) & (modeled > 0) & (distance.reshape(-1, 2).max(1) < 1)
    observed = np.array([float(row["seconds"]) / 60 for row in records])
    return (
        modeled[valid],
        observed[valid],
        sum(int(row["trips"]) for row, ok in zip(records, valid, strict=True) if ok),
    )


def benchmark():
    training, testing = "2026-01-05", "2026-02-02"
    a, b = download(training), download(testing)
    report = {"source": URL, "fit_week": training, "test_week": testing}
    for key in ("chicago", "chicago_directed"):
        r = Region(key)
        x, y, _ = paired(r, a)
        scale = float(np.median(y / x))
        u, v, n = paired(r, b)
        report[key] = {
            "fit_pairs": len(x),
            "test_pairs": len(u),
            "test_trips": n,
            "time_multiplier": scale,
            "raw_mae_minutes": float(np.abs(u - v).mean()),
            "adjusted_mae_minutes": float(np.abs(u * scale - v).mean()),
            "mean_observed_minutes": float(v.mean()),
        }
    Path("taxi_check.json").write_text(json.dumps(report, indent=2, allow_nan=False))
    print(report)


if __name__ == "__main__":
    benchmark()
