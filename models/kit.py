"""Small modelling kit: collect faces by material, then hand Blender finished meshes.

Models face -Y (the road), stand on z = 0 and are in metres. UVs are metres too, so one
brick texture fits every wall. The app owns the materials and finds them by name.
"""

import math
import random

import bpy

FONTS = {}


def rgb(code):
    """Hex as a screen shows it, to the linear numbers a mesh stores."""
    v = [int(code[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in v)


WHITE = (1.0, 1.0, 1.0)


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    FONTS.clear()


def material(name):
    return bpy.data.materials.get(name) or bpy.data.materials.new(name)


def cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def sub(a, b):
    return tuple(p - q for p, q in zip(a, b))


def normal(pts):
    n = (0.0, 0.0, 0.0)
    for i in range(len(pts)):
        c = cross(pts[i], pts[(i + 1) % len(pts)])
        n = tuple(p + q for p, q in zip(n, c))
    size = math.sqrt(sum(v * v for v in n)) or 1
    return tuple(v / size for v in n)


def metres(pts, n):
    """Lay the texture flat on whichever way the face points."""
    ax, ay, az = (abs(v) for v in n)
    if az > 0.72:
        return [(p[0], p[1]) for p in pts]
    if az > 0.12:  # a slope: run the courses along the eaves
        rise = 1 / math.sqrt(max(1e-6, 1 - n[2] ** 2))
        return [((p[1] if ax > ay else p[0]), p[2] * rise) for p in pts]
    if abs(n[0]) > 0.02 and abs(n[1]) > 0.02:
        return [(p[0] * -n[1] + p[1] * n[0], p[2]) for p in pts]
    return [((p[1] if ax > ay else p[0]), p[2]) for p in pts]


class Model:
    def __init__(self, name, seed=1):
        self.name, self.parts, self.rng = name, {}, random.Random(seed)

    def face(self, mat, pts, color=WHITE, uv=None, smooth=False):
        self.mesh(mat, pts, [tuple(range(len(pts)))], color, [uv] if uv else None, smooth)

    def mesh(self, mat, verts, faces, color=WHITE, uvs=None, smooth=False):
        """Faces that share vertices here are shaded as one surface when smooth is on."""
        p = self.parts.setdefault(mat, {"v": [], "f": [], "uv": [], "c": [], "s": []})
        base = len(p["v"])
        p["v"] += [tuple(v) for v in verts]
        for i, f in enumerate(faces):
            pts = [verts[k] for k in f]
            p["f"].append(tuple(base + k for k in f))
            p["uv"] += uvs[i] if uvs and uvs[i] else metres(pts, normal(pts))
            p["c"] += [color[k] for k in f] if isinstance(color, list) else [color] * len(f)
            p["s"].append(smooth)

    def box(self, mat, x0, x1, y0, y1, z0, z1, color=WHITE, bevel=0.0, skip=""):
        """A box. `skip` leaves out hidden sides: any of l r f b t d (left right front back top down)."""
        if bevel:
            return self.soft_box(mat, x0, x1, y0, y1, z0, z1, color, bevel, skip)
        a, b, c, d = (x0, y0), (x1, y0), (x1, y1), (x0, y1)
        for key, p, q in (("f", a, b), ("r", b, c), ("b", c, d), ("l", d, a)):
            if key not in skip:
                self.face(mat, [(*p, z0), (*q, z0), (*q, z1), (*p, z1)], color)
        if "t" not in skip:
            self.face(mat, [(*a, z1), (*b, z1), (*c, z1), (*d, z1)], color)
        if "d" not in skip:
            self.face(mat, [(*d, z0), (*c, z0), (*b, z0), (*a, z0)], color)

    def soft_box(self, mat, x0, x1, y0, y1, z0, z1, color, e, skip):
        """Same box with its upright and top edges cut at 45 degrees, so they catch light."""
        ring = [(x0 + e, y0), (x1 - e, y0), (x1, y0 + e), (x1, y1 - e), (x1 - e, y1), (x0 + e, y1), (x0, y1 - e), (x0, y0 + e)]
        inner = [(x0 + e, y0 + e), (x1 - e, y0 + e), (x1 - e, y0 + e), (x1 - e, y1 - e), (x1 - e, y1 - e), (x0 + e, y1 - e), (x0 + e, y1 - e), (x0 + e, y0 + e)]
        sides = "f.r.b.l."
        for i in range(8):
            j = (i + 1) % 8
            if sides[i] in skip:
                continue
            self.face(mat, [(*ring[i], z0), (*ring[j], z0), (*ring[j], z1 - e), (*ring[i], z1 - e)], color)
            top = [(*ring[i], z1 - e), (*ring[j], z1 - e), (*inner[j], z1), (*inner[i], z1)]
            self.face(mat, top if i % 2 == 0 else top[:3], color)
        if "t" not in skip:
            self.face(mat, [(x0 + e, y0 + e, z1), (x1 - e, y0 + e, z1), (x1 - e, y1 - e, z1), (x0 + e, y1 - e, z1)], color)
        if "d" not in skip:
            self.face(mat, [(*p, z0) for p in ring[::-1]], color)

    def prism(self, mat, ring, z0, z1, color=WHITE, top=None, top_mat=None, sides=True):
        """Walls around a counter-clockwise outline, with a flat lid."""
        n = len(ring)
        if sides:
            for i in range(n):
                a, b = ring[i], ring[(i + 1) % n]
                self.face(mat, [(*a, z0), (*b, z0), (*b, z1), (*a, z1)], color)
        self.face(top_mat or mat, [(*p, z1) for p in ring], top or color)

    def tube(self, mat, a, b, r0, r1=None, sides=10, color=WHITE, caps=True):
        """A round bar from a to b."""
        r1 = r0 if r1 is None else r1
        d = sub(b, a)
        size = math.sqrt(sum(v * v for v in d)) or 1
        d = tuple(v / size for v in d)
        u = cross(d, (0, 0, 1) if abs(d[2]) < 0.9 else (1, 0, 0))
        k = math.sqrt(sum(v * v for v in u))
        u = tuple(v / k for v in u)
        w = cross(d, u)
        ring = lambda c, r: [tuple(c[k] + r * (math.cos(t) * u[k] + math.sin(t) * w[k]) for k in range(3)) for t in (2 * math.pi * i / sides for i in range(sides))]  # noqa: E731
        lo, hi = ring(a, r0), ring(b, r1)
        around = 2 * math.pi * max(r0, r1)
        faces, uvs = [], []
        for i in range(sides):
            j = (i + 1) % sides
            faces.append((i, j, sides + j, sides + i))
            uvs.append([(i / sides * around, 0), ((i + 1) / sides * around, 0), ((i + 1) / sides * around, size), (i / sides * around, size)])
        self.mesh(mat, lo + hi, faces, color, uvs, smooth=True)
        if caps:
            self.face(mat, lo[::-1], color)
            self.face(mat, hi, color)

    # ---------- walls and windows ----------

    def wall(self, mat, start, end, z0, z1, holes=(), color=WHITE, deep=0.14):
        """A wall seen from its right-hand side, with openings (from, to, bottom, top) cut in it."""
        dx, dy = end[0] - start[0], end[1] - start[1]
        long = math.hypot(dx, dy)
        dx, dy = dx / long, dy / long
        at = lambda u, z, back=0.0: (start[0] + dx * u - dy * back, start[1] + dy * u + dx * back, z)  # noqa: E731
        us = sorted({0.0, long, *(v for h in holes for v in h[:2])})
        for a, b in zip(us, us[1:]):
            mid = (a + b) / 2
            cuts = sorted((h[2], h[3]) for h in holes if h[0] < mid < h[1])
            z = z0
            for low, high in [*cuts, (z1, z1)]:
                if low - z > 1e-4:
                    self.face(mat, [at(a, z), at(b, z), at(b, low), at(a, low)], color)
                z = high
        for u0, u1, v0, v1 in holes:
            for q in (
                [(u0, v0), (u0, v1)], [(u0, v1), (u1, v1)], [(u1, v1), (u1, v0)], [(u1, v0), (u0, v0)],
            ):
                (p, a), (r, b) = q
                self.face(mat, [at(p, a, deep), at(r, b, deep), at(r, b), at(p, a)], tuple(c * 0.92 for c in color))
        return at

    def window(self, at, u0, u1, v0, v1, style="sash", deep=0.14, trim=WHITE, sill="stone", sill_color=WHITE, floor=0.0, lamp=None, glass="glass"):
        """Frame, glass and sill in an opening. The glass UV holds when its light goes on, and the floor plus the height within the window."""
        f, y = 0.055, deep - 0.05
        put = lambda a, b, c, d, back=y: self.face("trim", [at(a, c, back), at(b, c, back), at(b, d, back), at(a, d, back)], trim)  # noqa: E731
        edge = lambda a, b, c, d: (put(a, b, c, d), self.face("trim", [at(a, d, y), at(b, d, y), at(b, d, deep), at(a, d, deep)], trim), self.face("trim", [at(b, c, y), at(a, c, y), at(a, c, deep), at(b, c, deep)], trim))  # noqa: E731
        edge(u0, u1, v0, v0 + f)
        edge(u0, u1, v1 - f, v1)
        put(u0, u0 + f, v0 + f, v1 - f)
        put(u1 - f, u1, v0 + f, v1 - f)
        mid = (v0 + v1) / 2
        if style in ("sash", "pair"):
            edge(u0 + f, u1 - f, mid - f / 2, mid + f / 2)
        if style in ("pair", "mullion", "grid"):
            n = 2 if style != "grid" else max(2, round((u1 - u0) / 1.1))
            for i in range(1, n):
                c = u0 + (u1 - u0) * i / n
                put(c - f / 2, c + f / 2, v0 + f, v1 - f)
        if style == "grid":
            edge(u0 + f, u1 - f, v0 + (v1 - v0) * 0.7, v0 + (v1 - v0) * 0.7 + f)
        on = self.rng.random() if lamp is None else lamp
        self.face(glass, [at(u0, v0, deep), at(u1, v0, deep), at(u1, v1, deep), at(u0, v1, deep)], WHITE, [(on, floor), (on, floor), (on, floor + 0.98), (on, floor + 0.98)])
        if sill:
            s, o, t = 0.08, -0.06, 0.1
            c = [at(u0 - s, v0 - t, o), at(u1 + s, v0 - t, o), at(u1 + s, v0, o), at(u0 - s, v0, o)]
            b = [at(u0 - s, v0 - t, 0.02), at(u1 + s, v0 - t, 0.02), at(u1 + s, v0, deep), at(u0 - s, v0, deep)]
            self.face(sill, c, sill_color)
            self.face(sill, [c[3], c[2], b[2], b[3]], sill_color)
            self.face(sill, [c[1], c[0], b[0], b[1]], sill_color)
            self.face(sill, [c[0], c[3], b[3], b[0]], sill_color)
            self.face(sill, [c[2], c[1], b[1], b[2]], sill_color)

    def text(self, mat, words, size, place, color=WHITE, deep=0.02, font="700", align="CENTER"):
        """Real letters. `place` turns (across, up, out) into a point."""
        if font not in FONTS:
            FONTS[font] = bpy.data.fonts.load(str(__import__("pathlib").Path(__file__).parent / "fonts" / f"Overpass-{font}.ttf"))
        c = bpy.data.curves.new("text", "FONT")
        c.body, c.font, c.size, c.extrude = words, FONTS[font], size, deep / 2
        c.align_x, c.align_y, c.resolution_u = align, "CENTER", 3
        o = bpy.data.objects.new("text", c)
        bpy.context.scene.collection.objects.link(o)
        m = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        back = min((v.co.z for v in m.vertices), default=0)
        verts = [place(v.co.x, v.co.y, v.co.z - back) for v in m.vertices]
        faces = [tuple(p.vertices) for p in m.polygons if p.normal.z > -0.5]
        self.mesh(mat, verts, faces, color)
        bpy.data.objects.remove(o)
        bpy.data.meshes.remove(m)

    # ---------- hand over to Blender ----------

    def build(self, parent=None, at=(0, 0, 0)):
        mesh = bpy.data.meshes.new(self.name)
        verts, faces, uvs, cols, slots, smooth = [], [], [], [], [], []
        for slot, (name, p) in enumerate(self.parts.items()):
            mesh.materials.append(material(name))
            base = len(verts)
            verts += p["v"]
            faces += [tuple(base + k for k in f) for f in p["f"]]
            uvs += p["uv"]
            cols += p["c"]
            slots += [slot] * len(p["f"])
            smooth += p["s"]
        mesh.from_pydata(verts, [], faces)
        layer = mesh.uv_layers.new(name="UVMap")
        layer.data.foreach_set("uv", [v for q in uvs for v in q])
        tint = mesh.color_attributes.new("Color", "FLOAT_COLOR", "CORNER")
        tint.data.foreach_set("color", [v for c in cols for v in (*c, 1.0)])
        mesh.color_attributes.active_color = tint
        mesh.polygons.foreach_set("material_index", slots)
        mesh.polygons.foreach_set("use_smooth", smooth)
        mesh.update()
        o = bpy.data.objects.new(self.name, mesh)
        o.location = at
        o.parent = parent
        bpy.context.scene.collection.objects.link(o)
        return o


def export(path):
    bpy.ops.export_scene.gltf(
        filepath=str(path), export_format="GLB", export_yup=True, export_apply=True, export_animations=False,
        export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_materials="EXPORT", export_image_format="NONE",
        export_skins=False, export_morph=False, export_lights=False, export_cameras=False,
    )  # fmt: skip
    tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects if o.type == "MESH"}
    print(path.name, {k: v for k, v in sorted(tris.items())}, "triangles,", sum(tris.values()), "in all")
