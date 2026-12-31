"""One flat, metre-based coordinate frame per city.

x is east and y is north of the view centre. It is Web Mercator scaled by the cosine of the
centre latitude, so aerial photos, streets and buildings line up exactly.
"""

from math import atan, cos, exp, log, pi, radians, tan

import numpy as np

R = 6378137
# half: half-width of the whole view in metres. core: half-width of the detailed middle.
VIEWS = {
    "chicago": {"lat": 41.6587, "lon": -87.6782, "half": 13000, "core": 4000},
    "sf": {"lat": 37.7630, "lon": -122.4350, "half": 9000, "core": 4000},
    "houston": {"lat": 29.7400, "lon": -95.3750, "half": 13000, "core": 4000},
    "fresno": {"lat": 36.7650, "lon": -119.7850, "half": 11000, "core": 4000},
    "nyc": {"lat": 40.6950, "lon": -73.9500, "half": 13000, "core": 4000},
}


class Frame:
    def __init__(self, key):
        v = VIEWS[key]
        self.lat, self.lon, self.half, self.core = (
            v["lat"],
            v["lon"],
            v["half"],
            v["core"],
        )
        self.scale = cos(radians(self.lat))
        self.mx = R * radians(self.lon)
        self.my = R * log(tan(pi / 4 + radians(self.lat) / 2))

    def xy(self, lonlat):
        a = np.asarray(lonlat, dtype=float)
        x = (R * np.radians(a[..., 0]) - self.mx) * self.scale
        y = (
            R * np.log(np.tan(np.pi / 4 + np.radians(a[..., 1]) / 2)) - self.my
        ) * self.scale
        return np.stack([x, y], -1)

    def bounds(self, half=None):
        reach = (half or self.half) / self.scale
        lon = lambda x: x / R * 180 / pi  # noqa: E731
        lat = lambda y: (2 * atan(exp(y / R)) - pi / 2) * 180 / pi  # noqa: E731
        return (
            lon(self.mx - reach),
            lat(self.my - reach),
            lon(self.mx + reach),
            lat(self.my + reach),
        )
