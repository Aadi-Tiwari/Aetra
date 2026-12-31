import json
from functools import lru_cache

import numpy as np
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra

from prepare import REGIONS as BASE_REGIONS

REGIONS = {**BASE_REGIONS, **{k + "_directed": v for k, v in BASE_REGIONS.items()}}


class Region:
    def __init__(self, key):
        with np.load(key + ".npz") as f:
            self.edges = f["edges"]
            self.coords = f["coords"]
            self.meta = json.loads(str(f["meta"]))
        self.directed = self.meta.get("directed", False)
        self.tracts = self.meta["tracts"]
        self.sites = self.meta["hospitals"]
        self.ids = [h["id"] for h in self.sites]
        self.pop = np.array([t["pop"] for t in self.tracts])
        self.nodes = np.array([t["node"] for t in self.tracts])
        self.hubs = np.array([h["node"] for h in self.sites])
        self.graph = self.network([])
        self.dist = self.times(self.graph, self.hubs)
        self.base = self.dist.min(axis=0)

    def network(self, blocked):
        edges = self.edges
        if blocked:
            if set(blocked) - set(edges[:, 3]):
                raise ValueError("Unknown road segment")
            edges = edges[~np.isin(edges[:, 3], blocked)]
        # Keep the fastest parallel edge. Sparse matrix construction sums duplicates.
        # Search backwards from destinations so each label is an inbound trip.
        if self.directed:
            b, a = edges[:, :2].astype(int).T
        else:
            a, b = np.sort(edges[:, :2].astype(int), axis=1).T
        n = len(self.coords)
        order = np.lexsort((edges[:, 2], a * n + b))
        pair = (a * n + b)[order]
        idx = order[np.r_[True, np.diff(pair) != 0]] if len(order) else order
        return csr_matrix((edges[idx, 2], (a[idx], b[idx])), shape=(n, n))

    def times(self, graph, nodes):
        return np.vstack(
            [
                dijkstra(graph, directed=self.directed, indices=nodes[i : i + 8])[
                    :, self.nodes
                ]
                for i in range(0, len(nodes), 8)
            ]
        )

    def scenario(self, closed, blocked):
        if set(closed) - set(self.ids):
            raise ValueError("Unknown hospital")
        graph = self.network(blocked) if blocked else self.graph
        dist = self.times(graph, self.hubs) if blocked else self.dist.copy()
        dist[np.isin(self.ids, closed)] = np.inf
        return graph, dist

    def metrics(self, t, limit):
        ok = np.isfinite(t)
        covered = t <= limit
        return {
            "population": int(self.pop.sum()),
            "covered": int(self.pop[covered].sum()),
            "lost_coverage": int(self.pop[(self.base <= limit) & ~covered].sum()),
            "unreachable": int(self.pop[~ok].sum()),
            "mean_minutes_reachable": float(np.average(t[ok], weights=self.pop[ok]))
            if ok.any()
            else None,
        }

    def run(
        self, closed, blocked, limit, candidates=(), budget=0, objective="coverage"
    ):
        graph, dist = self.scenario(closed, blocked)
        delayed_pairs = int(
            np.count_nonzero(
                (dist > self.dist + 1e-6) & (~np.isin(self.ids, closed))[:, None]
            )
        )
        before = dist.min(0)
        current = before.copy()
        labels = self.ids.copy()
        selected = []
        if candidates:
            lookup = {t["id"]: t["node"] for t in self.tracts}
            if set(candidates) - lookup.keys():
                raise ValueError("Unknown candidate tract")
            trial = self.times(graph, np.array([lookup[c] for c in candidates]))
            weights = self.pop.astype(float)
            if objective == "resilience":
                # Double weight for residents who have lost threshold access.
                weights[(self.base <= limit) & (before > limit)] *= 2
            for _ in range(budget):
                gains = ((trial <= limit) & (current > limit)) @ weights
                i = int(gains.argmax())
                if gains[i] <= 0:
                    break
                current = np.minimum(current, trial[i])
                dist = np.vstack([dist, trial[i]])
                labels.append("proposed:" + candidates[i])
                selected.append(
                    {
                        "tract": candidates[i],
                        "weighted_gain": float(gains[i]),
                        "covered": int(self.pop[current <= limit].sum()),
                    }
                )
        assignment = dist.argmin(0)
        rows = []
        for j, t in enumerate(self.tracts):
            rows.append(
                {
                    "id": t["id"],
                    "baseline": minutes(self.base[j]),
                    "disrupted": minutes(before[j]),
                    "final": minutes(current[j]),
                    "facility": labels[assignment[j]]
                    if np.isfinite(current[j])
                    else None,
                }
            )
        return {
            "region": self.meta["region"],
            "threshold_minutes": limit,
            "delayed_open_facility_pairs": delayed_pairs,
            "baseline": self.metrics(self.base, limit),
            "disrupted": self.metrics(before, limit),
            "final": self.metrics(current, limit),
            "selected": selected,
            "tracts": rows,
        }


def minutes(x):
    return float(x) if np.isfinite(x) else None


@lru_cache(maxsize=10)
def region(key):
    if key not in REGIONS:
        raise ValueError("Unknown region")
    return Region(key)
