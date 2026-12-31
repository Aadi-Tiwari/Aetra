"""Service-specific nearest destinations and travel-time sensitivity."""

import json
from functools import lru_cache
from pathlib import Path

import numpy as np
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree

from engine import minutes


@lru_cache(maxsize=10)
def centers(r):
    raw = json.loads(Path("centers.json").read_text())
    scale = np.array([111.2 * np.cos(np.radians(r.coords[:, 1].mean())), 111.2])
    tree = cKDTree(r.coords * scale)
    points = np.array([t["point"][::-1] for t in raw.values()])
    distances, nodes = tree.query(points * scale)
    return [
        {
            "id": t["id"],
            "name": t["name"],
            "lat": t["point"][0],
            "lon": t["point"][1],
            "node": int(node),
            "snap_km": round(float(distance), 4),
        }
        for t, distance, node in zip(raw.values(), distances, nodes, strict=True)
        if distance <= 1
    ]


def nearest(r, graph, sites, closed):
    if set(closed) - {s["id"] for s in sites}:
        raise ValueError("Unknown facility for this service")
    active = {s["node"]: s["id"] for s in reversed(sites) if s["id"] not in closed}
    if not active:
        return np.full(len(r.nodes), np.inf), [None] * len(r.nodes)
    dist, _, source = dijkstra(
        graph,
        directed=r.directed,
        indices=list(active),
        min_only=True,
        return_predecessors=True,
    )
    return dist[r.nodes], [active.get(node) for node in source[r.nodes]]


def analyze(r, sites, closed, blocked, threshold, factors):
    base, _ = nearest(r, r.graph, sites, [])
    graph = r.network(blocked) if blocked else r.graph
    after, assignment = nearest(r, graph, sites, closed)

    def summary(times, factor):
        values = r.metrics(times * factor, threshold)
        values["lost_coverage"] = int(
            r.pop[(base * factor <= threshold) & (times * factor > threshold)].sum()
        )
        return values

    return {
        "scenarios": [
            {
                "time_multiplier": f,
                "baseline": summary(base, f),
                "disrupted": summary(after, f),
            }
            for f in factors
        ],
        "tracts": [
            {
                "id": t["id"],
                "baseline": minutes(b),
                "disrupted": minutes(d),
                "facility": site,
            }
            for t, b, d, site in zip(r.tracts, base, after, assignment, strict=True)
        ],
    }
