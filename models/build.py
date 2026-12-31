"""Builds the hospital, the ambulance and the small map car for web/public/models.

    python build.py [hospital vehicles]

Needs Blender's Python module (pip install bpy==5.3.1). Then run `node pack.mjs` to shrink the files.
"""

import pathlib
import sys

import bpy

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import hospital  # noqa: E402
import vehicles  # noqa: E402
from kit import clear, export  # noqa: E402

OUT = HERE / "out"


def empty(name):
    o = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(o)
    return o


SETS = {
    "hospital": lambda: hospital.metrosouth().build(),
    "vehicles": lambda: vehicles.fleet(empty),
}

if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    for name in sys.argv[1:] or SETS:
        clear()
        SETS[name]()
        export(OUT / f"{name}.glb")
