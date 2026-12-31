import io
import json
import time
import urllib.request as web
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from xml.etree import ElementTree

import numpy as np
import pyarrow.parquet as pq

HOST = "https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/"
PREFIX = "release/2026-12-16.0/theme=transportation/type=segment/"
CACHE = Path("geo_cache")
CACHE.mkdir(exist_ok=True)


def fetch(url, span):
    for i in range(4):
        try:
            with web.urlopen(
                web.Request(url, headers={"Range": "bytes=" + span}), timeout=60
            ) as r:
                if r.status != 206:
                    raise ValueError("Expected partial content")
                return r.read()
        except OSError:
            if i == 3:
                raise
            time.sleep(2**i)


def index():
    root = ElementTree.fromstring(
        web.urlopen(HOST + "?list-type=2&prefix=" + PREFIX, timeout=30).read()
    )
    return [
        (v.findtext("{*}Key"), int(v.findtext("{*}Size")))
        for v in root.findall("{*}Contents")
    ]


def footer(item):
    key, _size = item
    path = CACHE / (Path(key).stem + ".footer")
    if not path.exists():
        data = fetch(HOST + key, "-2300000")
        length = int.from_bytes(data[-8:-4], "little") + 8
        if length > len(data):
            data = fetch(HOST + key, "-" + str(length))
        path.write_bytes(data[-length:])
    return pq.read_metadata(io.BytesIO(b"PAR1" + path.read_bytes()))


def bounds(key):
    with np.load(key + ".npz") as f:
        pts = f["coords"]
    return [*(pts.min(0) - 0.005), *(pts.max(0) + 0.005)]


def scan(item):
    meta = footer(item)
    cols = {meta.schema.column(i).path: i for i in range(meta.num_columns)}
    hits = []
    for i in range(meta.num_row_groups):
        rg = meta.row_group(i)
        a, b, c, d = [
            rg.column(cols["bbox." + k]).statistics
            for k in ("xmin", "ymin", "xmax", "ymax")
        ]
        for name, (x, y, X, Y) in BOXES.items():
            if c.max >= x and d.max >= y and a.min <= X and b.min <= Y:
                hits.append([name, i])
    return item, hits


BOXES = {k: bounds(k) for k in ("nyc", "fresno", "houston", "chicago")}
if __name__ == "__main__":
    with ThreadPoolExecutor(6) as pool:
        found = [(k, h) for k, h in pool.map(scan, index()) if h]
    (CACHE / "hits.json").write_text(json.dumps(found))
    print(len(found), sum(len(h) for k, h in found))


def chunk(task):
    item, i = task
    key, _size = item
    path = CACHE / (Path(key).stem + f"-{i}.bin")
    if not path.exists():
        rg = footer(item).row_group(i)
        positions = []
        for c in range(rg.num_columns):
            col = rg.column(c)
            pos = col.dictionary_page_offset or col.data_page_offset
            positions.append((pos, pos + col.total_compressed_size))
        start = min(p[0] for p in positions)
        end = max(p[1] for p in positions)
        data = fetch(HOST + key, f"{start}-{end - 1}")
        if len(data) != end - start:
            raise ValueError("Incomplete download")
        path.write_bytes(start.to_bytes(8, "little") + data)
    return path


class Window(io.BytesIO):
    def __init__(self, path, size):
        data = path.read_bytes()
        self.offset = int.from_bytes(data[:8], "little")
        self.size = size
        super().__init__(data[8:])

    def seek(self, pos, whence=0):
        if whence == 2:
            pos += self.size
        elif whence == 1:
            pos += self.tell()
        self.position = pos
        return pos

    def tell(self):
        return getattr(self, "position", 0)

    def read(self, size=-1):
        super().seek(self.position - self.offset)
        result = super().read(size)
        self.position += len(result)
        return result


def table(item, i):
    with Window(chunk((item, i)), item[1]) as f:
        reader = pq.ParquetFile(f, metadata=footer(item))
        return reader.read_row_group(
            i,
            columns=[
                "geometry",
                "class",
                "subtype",
                "names.primary",
                "bbox",
                "connectors",
                "access_restrictions",
                "speed_limits",
            ],
        )
