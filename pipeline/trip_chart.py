"""The test trips behind the 'How it was checked' chart: estimate, real minutes and trip count.

Run from backend/ after ride_check.py. It reuses the downloads in data_local/.
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

from ride_check import TEST, download  # noqa: E402
from engine import Region  # noqa: E402
from travel_check import paired  # noqa: E402

check = json.loads((ROOT / "backend" / "ride_check.json").read_text())
clear, real, trips = paired(Region("chicago"), download(TEST))
estimate = check["start_minutes"] + check["minutes_per_clear_minute"] * clear
assert trips == check["test_trips"] and len(clear) == check["test_pairs"]
points = [[round(float(e), 1), round(float(r), 1)] for e, r in zip(estimate, real, strict=True)]
out = ROOT / "web" / "public" / "data" / "trips.json"
out.write_text(json.dumps({"trips": trips, "points": points}, separators=(",", ":")))
print(len(points), "routes", trips, "trips", out.stat().st_size, "bytes", max(p[0] for p in points), max(p[1] for p in points))
