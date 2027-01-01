"""Download Overture building footprints for each city view and pack them for the browser.

Only the row groups that touch a view are fetched. Every building becomes an oriented box
(center, size, angle, height). Large buildings also keep their real outline.
"""

import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlretrieve

import numpy as np
import pyarrow.parquet as pq
import shapely

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))
import overture  # noqa: E402
from frame import VIEWS, Frame  # noqa: E402

STAC = Path("geo_cache/stac.parquet")


def items(collection, box):
    """The Overture files of this release that touch a box."""
    if not STAC.exists():
        release = overture.PREFIX.split("/")[1]
        urlretrieve(f"https://stac.overturemaps.org/{release}/collections.parquet", STAC)
    table = pq.read_table(STAC, columns=["collection", "bbox", "assets"])
    x, y, X, Y = box
    for row in table.to_pylist():
        b = row["bbox"]
        if row["collection"] != collection:
            continue
        if b["xmax"] >= x and b["ymax"] >= y and b["xmin"] <= X and b["ymin"] <= Y:
            asset = row["assets"]["aws"]
            yield asset["href"].removeprefix(overture.HOST), asset["file:size"]


def groups(item, box):
    meta = overture.footer(item)
    cols = {meta.schema.column(i).path: i for i in range(meta.num_columns)}
    x, y, X, Y = box
    for i in range(meta.num_row_groups):
        rg = meta.row_group(i)
        a, b, c, d = [
            rg.column(cols["bbox." + k]).statistics
            for k in ("xmin", "ymin", "xmax", "ymax")
        ]
        if c.max >= x and d.max >= y and a.min <= X and b.min <= Y:
            yield item, i


def read(task, columns):
    item, i = task
    with overture.Window(overture.chunk(task), item[1]) as f:
        return pq.ParquetFile(f, metadata=overture.footer(item)).read_row_group(
            i, columns=columns
        )


def main(key):
    box = Frame(key).bounds()
    tasks = [t for item in items("building", box) for t in groups(item, box)]
    size = sum(
        overture.footer(item).row_group(i).total_byte_size for item, i in tasks
    )
    print(key, len(tasks), "row groups", round(size / 1e6), "MB unpacked", flush=True)
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(overture.chunk, tasks))
    x, y, X, Y = box
    geoms, heights, known, classes = [], [], [], []
    for task in tasks:
        t = read(task, ["geometry", "height", "num_floors", "subtype", "is_underground"])
        g = shapely.from_wkb(t["geometry"].to_numpy(zero_copy_only=False))
        c = shapely.centroid(g)
        cx, cy = shapely.get_x(c), shapely.get_y(c)
        keep = (cx >= x) & (cx <= X) & (cy >= y) & (cy <= Y)
        under = np.array([bool(v) for v in t["is_underground"].to_pylist()])
        keep &= ~under
        h = t["height"].to_numpy(zero_copy_only=False).astype(float)
        fl = t["num_floors"].to_numpy(zero_copy_only=False).astype(float)
        est = np.where(np.isfinite(h), h, fl * 3.3)
        geoms.append(g[keep])
        heights.append(est[keep])
        known.append(np.isfinite(est)[keep])
        classes.append(np.array(t["subtype"].to_pylist(), dtype=object)[keep])
    geoms = np.concatenate(geoms)
    heights = np.concatenate(heights)
    known = np.concatenate(known)
    classes = np.concatenate(classes)
    np.savez_compressed(
        f"geo_cache/buildings_{key}.npz",
        wkb=np.array(shapely.to_wkb(geoms), dtype=object),
        height=heights,
        known=known,
        subtype=classes.astype(str),
    )
    print(
        key,
        len(geoms),
        "buildings, height known for %.1f%%" % (100 * known.mean()),
        "median %.1f max %.0f" % (np.nanmedian(heights), np.nanmax(heights)),
        json.dumps(dict(zip(*[v.tolist() for v in np.unique(classes.astype(str), return_counts=True)]))),
        flush=True,
    )


if __name__ == "__main__":
    for name in sys.argv[1:] or VIEWS:
        main(name)
