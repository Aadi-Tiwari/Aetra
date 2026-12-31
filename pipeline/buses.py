"""How long the trip to an emergency room takes by bus and train, with MetroSouth open and closed.

Uses the public CTA, Pace and Metra timetables for one ordinary weekday. For each of the 686 homes it finds the
fastest trip for every five minutes from 8 am to 8 pm, waiting included, and keeps the middle one.
Run after cars.py: uv run python ../pipeline/buses.py
"""

import json
import zipfile
from pathlib import Path
from urllib.request import Request, urlopen

import numpy as np
import polars as pl
from frame import Frame
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "backend" / "geo_cache"
DATA = ROOT / "web" / "public" / "data"
FEEDS = {
    "cta": "https://www.transitchicago.com/downloads/sch_data/google_transit.zip",
    "pace": "https://www.pacebus.com/gtfsdownload",
    "metra": "https://schedules.metrarail.com/gtfs/schedule.zip",
}
DAY, WEEKDAY = "20270112", "tuesday"
WALK = 80 / 1.3  # straight metres a minute: 4.8 km/h, and streets are about 1.3 times the straight line
TO_STOP, BETWEEN, ONLY_WALK = 800, 400, 2500  # the farthest walks, in straight metres
CHANGE = 1  # minutes to spare when boarding
FIRST, LAST, END = 8 * 60, 20 * 60, 23 * 60 + 30
NEVER = -1e9


def table(z, name, columns):
    t = pl.read_csv(z.read(name + ".txt"), infer_schema=False)
    t = t.rename({c: c.strip().lstrip("\ufeff") for c in t.columns})
    t = t.with_columns(pl.lit("0").alias(c) for c in columns if c not in t.columns)
    return t.select(pl.col(c).str.strip_chars() for c in columns)


def minutes(name):
    part = pl.col(name).str.split_exact(":", 2).struct
    return sum(part.field(f"field_{i}").cast(pl.Float64) * w for i, w in enumerate((60, 1, 1 / 60))).alias(name)


def feed(key, f):
    """Stops near Blue Island, and each hop between two stops on the day."""
    path = CACHE / f"timetable_{key}.zip"
    if not path.exists():
        with urlopen(Request(FEEDS[key], headers={"User-Agent": "map-check/1.0"}), timeout=300) as answer:
            path.write_bytes(answer.read())
    with zipfile.ZipFile(path) as z:
        week = table(z, "calendar", ["service_id", WEEKDAY, "start_date", "end_date"])
        runs = set(week.filter((pl.col(WEEKDAY) == "1") & (pl.col("start_date") <= DAY) & (pl.col("end_date") >= DAY))["service_id"])
        for service, day, kind in table(z, "calendar_dates", ["service_id", "date", "exception_type"]).iter_rows():
            if day == DAY:
                (runs.add if kind == "1" else runs.discard)(service)
        trips = table(z, "trips", ["trip_id", "service_id"]).filter(pl.col("service_id").is_in(list(runs)))
        stops = table(z, "stops", ["stop_id", "stop_lat", "stop_lon"]).filter(pl.col("stop_lat") != "")
        xy = f.xy(stops.select(pl.col("stop_lon", "stop_lat").cast(pl.Float64)).to_numpy())
        near = np.abs(xy).max(1) < f.half + 4000
        stops, xy = stops.filter(near)["stop_id"], xy[near]
        times = table(z, "stop_times", ["trip_id", "stop_id", "stop_sequence", "arrival_time", "departure_time", "pickup_type", "drop_off_type"])
        times = times.filter(pl.col("stop_id").is_in(stops.implode())).join(trips, on="trip_id")
        times = times.filter((pl.col("arrival_time") != "") & (pl.col("departure_time") != ""))
    times = times.with_columns(pl.col("stop_sequence").cast(pl.Int32), minutes("arrival_time"), minutes("departure_time")).sort("trip_id", "stop_sequence")
    after = [pl.col(c).shift(-1).over("trip_id").alias(f"to_{c}") for c in ("stop_id", "arrival_time", "drop_off_type")]
    hops = times.with_columns(after).filter(pl.col("to_stop_id").is_not_null())
    hops = hops.filter((pl.col("departure_time") >= FIRST) & (pl.col("to_arrival_time") <= END))
    print(f"{key}: {len(runs)} services, {len(stops)} stops nearby, {len(hops)} hops")
    return stops.to_list(), xy, hops


def latest(goals, xy, hops, walks, ends):
    """For each stop, the latest minute you can stand there and still reach a goal by each end time."""
    ready = np.full((len(xy), len(ends)), NEVER)
    for g in goals:
        far = np.hypot(*(xy - g).T)
        for s in np.flatnonzero(far <= TO_STOP):
            ready[s] = np.maximum(ready[s], ends - far[s] / WALK)
    aboard = {}
    for trip, a, b, leave, arrive, on, off in hops:
        stay = aboard.get(trip)
        if off:
            can = ready[b] >= arrive
            stay = can if stay is None else stay | can
            aboard[trip] = stay
        if stay is None or not on or not stay.any():
            continue
        gain = stay & (ready[a] < leave - CHANGE)
        if gain.any():
            ready[a][gain] = leave - CHANGE
            for q, walk in walks[a]:
                row = ready[q]
                row[gain] = np.maximum(row[gain], leave - CHANGE - walk)
    return ready


def trips(homes, goals, xy, ready, tree, ends):
    """The middle trip time over the day from each home, or None when most departures can't get there."""
    leave, out = np.arange(FIRST, LAST + 1, 5), []
    for h in homes:
        best = np.full(len(ends), NEVER)
        for s in tree.query_ball_point(h, TO_STOP):
            best = np.maximum(best, ready[s] - np.hypot(*(xy[s] - h)) / WALK)
        best = np.maximum.accumulate(best)
        at = np.searchsorted(best, leave)
        took = np.where(at < len(ends), ends[np.minimum(at, len(ends) - 1)] - leave, np.inf)
        on_foot = min(np.hypot(*(np.asarray(g) - h)) for g in goals)
        if on_foot <= ONLY_WALK:
            took = np.minimum(took, on_foot / WALK)
        middle = float(np.median(took))
        out.append(round(middle) if middle <= 180 else None)
    return out


def main():
    f = Frame("chicago")
    names, places, hops = [], [], []
    for key in FEEDS:
        ids, xy, part = feed(key, f)
        number = {s: i + len(names) for i, s in enumerate(ids)}
        for trip, a, b, leave, arrive, on, off in part.select("trip_id", "stop_id", "to_stop_id", "departure_time", "to_arrival_time", "pickup_type", "to_drop_off_type").iter_rows():
            hops.append(((key, trip), number[a], number[b], leave, arrive, on in ("0", ""), off in ("0", "")))
        names += ids
        places.append(xy)
    xy = np.vstack(places)
    # Later hops first. Two hops of one trip can share a minute, so its own order breaks the tie.
    hops = [h for _, h in sorted(enumerate(hops), key=lambda p: (-p[1][3], -p[0]))]
    tree = cKDTree(xy)
    walks = [[(q, np.hypot(*(xy[q] - xy[s])) / WALK) for q in tree.query_ball_point(xy[s], BETWEEN) if q != s] for s in range(len(xy))]

    city, path = json.loads((DATA / "chicago" / "city.json").read_text(encoding="utf-8")), DATA / "drives.json"
    drives = json.loads(path.read_text(encoding="utf-8"))
    homes = np.array([car[1][:2] for car in drives["cars"]], float)
    metro = [(h["x"], h["y"]) for h in city["hospitals"] if h["id"] == "metrosouth"]
    others = [(h["x"], h["y"]) for h in city["hospitals"] if h["id"] != "metrosouth" and max(abs(h["x"]), abs(h["y"])) < f.half + 4000]
    ends, result = np.arange(FIRST, END + 1, dtype=float), []
    for goals in (metro + others, others):
        result.append(trips(homes, goals, xy, latest(goals, xy, hops, walks, ends), tree, ends))
    drives["bus"] = [list(pair) for pair in zip(*result, strict=True)]
    path.write_text(json.dumps(drives, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    both = np.array([p for p in drives["bus"] if None not in p], float)
    print(f"{len(both)} of {len(homes)} homes have a trip both ways. Average {both[:, 0].mean():.1f} then {both[:, 1].mean():.1f} minutes")
    print("middle half, before", np.percentile(both[:, 0], [25, 50, 75]), "after", np.percentile(both[:, 1], [25, 50, 75]))


if __name__ == "__main__":
    main()
