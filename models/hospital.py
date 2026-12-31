"""MetroSouth, from its real outline and its seven floors.

The outline is the building's shape in the open map data, turned so Gregory Street runs along the front.
The brick, windows and signs are drawn in: the open data has no picture of the walls.
"""

import math

from kit import WHITE, Model, rgb

FLOOR = 3.9
STONE = rgb("#d9d2c1")
TRIM = rgb("#dfe3e2")
PALE = rgb("#e7e1d2")


def around(ring):
    return list(zip(ring, ring[1:] + ring[:1]))


def pane(on, floor):
    return [(on, floor), (on, floor), (on, floor + 0.98), (on, floor + 0.98)]


def block(m, ring, z0, floors, bay=4.0, mat="brick", tint=WHITE, first=0, fronts=None, glass="ward", kind="pair", wide=2.3, tall=2.15, piers=True, parapet=1.0, roof=rgb("#c3c1ba"), lobby=()):
    """A block of rooms: a window for every bay on every floor. `fronts` limits the detail to walls people see."""
    top = z0 + floors * FLOOR
    for i, (p, q) in enumerate(around(ring)):
        long = math.dist(p, q)
        rich = fronts is None or i in fronts
        n = int((long - 0.8) / bay) if long > 3.4 else 0
        side = (long - n * bay) / 2
        holes, floor_of = [], {}
        for f in range(floors):
            if f == 0 and i in lobby:
                continue
            for k in range(n):
                c = side + (k + 0.5) * bay
                h = (c - wide / 2, c + wide / 2, z0 + f * FLOOR + 0.95, z0 + f * FLOOR + 0.95 + tall)
                holes.append(h)
                floor_of[h] = first + f
        glazed = [(side + 0.3 + k * bay, side + (k + 1) * bay - 0.3, z0 + 0.35, z0 + 3.1) for k in range(n)] if i in lobby else []
        at = m.wall(mat, p, q, z0, top + parapet, holes + glazed, tint, 0.2 if rich else 0.1)
        for h in holes:
            if rich:
                m.window(at, *h, style=kind, deep=0.2, trim=TRIM, sill="stone", sill_color=PALE, floor=floor_of[h], glass=glass)
            else:
                m.face(glass, [at(h[0], h[2], 0.1), at(h[1], h[2], 0.1), at(h[1], h[3], 0.1), at(h[0], h[3], 0.1)], WHITE, pane(m.rng.random(), floor_of[h]))
        for h in glazed:
            m.window(at, *h, style="grid", deep=0.2, trim=rgb("#4a5254"), sill=None, floor=first, glass=glass, lamp=0.05)
        flat = lambda a, b, c, d, o, col=STONE, mt="stone": m.face(mt, [at(a, c, -o), at(b, c, -o), at(b, d, -o), at(a, d, -o)], col)  # noqa: E731
        lid = lambda a, b, z, o, col=STONE, mt="stone": m.face(mt, [at(a, z, -o), at(b, z, -o), at(b, z, 0), at(a, z, 0)], col)  # noqa: E731
        if rich and piers and n:
            for k in range(n + 1):  # brick piers between the windows
                u = side + k * bay
                a, b = max(0.0, u - 0.42), min(long, u + 0.42)
                low = z0 + (FLOOR if i in lobby else 0.6)
                flat(a, b, low, top + 0.15, 0.16, tint, mat)
                for s, e in ((a, 1), (b, -1)):
                    w = [at(s, low, -0.16), at(s, low, 0), at(s, top + 0.15, 0), at(s, top + 0.15, -0.16)]
                    m.face(mat, w if e < 0 else w[::-1], tint)
                lid(a, b, top + 0.15, 0.16, tint, mat)
        for z, h, o in ((z0 + FLOOR - 0.42, 0.36, 0.22), (top + 0.15, 0.3, 0.24), (top + parapet - 0.16, 0.2, 0.12)):
            if rich or z > top + 0.5:
                flat(-0.1, long + 0.1, z, z + h, o, PALE)
                lid(-0.1, long + 0.1, z + h, o, PALE)
        m.face(mat, [at(long, top - 0.2, 0.3), at(0, top - 0.2, 0.3), at(0, top + parapet, 0.3), at(long, top + parapet, 0.3)], tint)
        m.face("stone", [at(-0.12, top + parapet + 0.04, -0.12), at(long + 0.12, top + parapet + 0.04, -0.12), at(long, top + parapet + 0.04, 0.3), at(0, top + parapet + 0.04, 0.3)], PALE)
    m.face("gravel", [(*p, top) for p in ring], roof)
    return top


def rooftop(m, x0, x1, y0, y1, z, seed):
    """Lift housing, air units and pipes, so the roof looks used."""
    r = __import__("random").Random(seed)
    m.box("metal", x0, x0 + 9, y0, y1, z, z + 4.2, rgb("#c9c8c0"), bevel=0.08, skip="d")
    for k in range(5):
        m.box("dark", x0 + 0.8 + k * 1.6, x0 + 1.9 + k * 1.6, y0 - 0.03, y0 + 0.02, z + 1.2, z + 3.2, rgb("#7d807d"))
    x = x0 + 12
    while x < x1 - 4:
        w, d, h = r.uniform(2.6, 4.4), r.uniform(2.2, 3.2), r.uniform(1.5, 2.2)
        y = r.uniform(y0, y1 - d)
        m.box("metal", x, x + w, y, y + d, z + 0.35, z + 0.35 + h, rgb("#d3d5d2"), bevel=0.07)
        m.box("dark", x + 0.25, x + w - 0.25, y - 0.02, y + 0.03, z + 0.7, z + h, rgb("#8c918f"))
        for c in range(int(w // 1.4)):
            m.tube("metal", (x + 0.8 + c * 1.4, y + d / 2, z + 0.35 + h), (x + 0.8 + c * 1.4, y + d / 2, z + 0.6 + h), 0.5, 0.5, 16, rgb("#a4a8a6"))
        x += w + r.uniform(2, 6)


def emergency(m, x0, x1, reach, y=0.0, word=1.15):
    """Ambulance entrance: canopy on columns, sliding doors, lit red sign."""
    z = 4.3
    m.box("trim", x0, x1, y - reach, y + 0.3, z, z + 0.75, rgb("#f3f3ef"), bevel=0.06)
    m.box("dark", x0 + 0.3, x1 - 0.3, y - reach + 0.3, y, z - 0.02, z + 0.02, rgb("#b9bcb9"))
    n = max(2, round((x1 - x0) / 7) + 1)
    for k in range(n):
        x = x0 + 1.0 + (x1 - x0 - 2) * k / (n - 1)
        m.box("stone", x - 0.32, x + 0.32, y - reach + 0.7, y - reach + 1.34, 0, z, PALE, bevel=0.06, skip="d")
        m.box("stone", x - 0.42, x + 0.42, y - reach + 0.6, y - reach + 1.44, 0, 0.7, STONE, bevel=0.05, skip="d")
    for k in range(round((x1 - x0) / 2.6)):  # lights under the canopy
        for r in (0.3, 0.7):
            c = x0 + 1.4 + k * 2.6
            if c < x1 - 0.8:
                m.box("canopy_light", c - 0.45, c + 0.45, y - reach * r - 0.14, y - reach * r + 0.14, z - 0.07, z - 0.02, WHITE, skip="t")
    mid = (x0 + x1) / 2
    w = word * 6.9
    f = y - reach - 0.14
    m.box("er_red", mid - w / 2, mid + w / 2, f, y - reach + 0.1, z - 0.32, z + 1.32, WHITE, bevel=0.05)
    m.text("er_white", "EMERGENCY", word, lambda u, v, o: (mid + u, f - 0.02 - o, z + 0.52 + v), deep=0.05, font="800")
    # Doors at the back of the canopy.
    a, b = mid - 3.4, mid + 3.4
    m.box("dark", a - 0.25, b + 0.25, y - 0.16, y, 0, 3.45, rgb("#3d4547"), skip="bd")
    for k in range(4):
        u = a + (b - a) * k / 4
        m.face("ward", [(u + 0.07, y - 0.18, 0.12), (u + (b - a) / 4 - 0.07, y - 0.18, 0.12), (u + (b - a) / 4 - 0.07, y - 0.18, 3.1), (u + 0.07, y - 0.18, 3.1)], WHITE, pane(0.02, 0))
    for k in range(5):
        x = x0 + 2 + (x1 - x0 - 4) * k / 4
        if abs(x - mid) > 2.8:
            m.tube("sign_yellow", (x, y - 1.6, 0), (x, y - 1.6, 1.05), 0.11, sides=12)


def metrosouth():
    m = Model("metrosouth", 2019)
    # The long wing on Gregory Street, with the angled end the real outline has.
    front = [(-38, 1.4), (47, 0), (47, 18.5), (20, 19), (-20, 19), (-42.5, 19), (-54, 13), (-50, 6)]
    top = block(m, front, 0, 7, fronts=(0, 1, 5, 6, 7), lobby=(0,))
    rooftop(m, -14, 44, 5, 14, top, 5)
    # Stair tower breaking the long front.
    tower = [(3.5, -1.8), (12.5, -1.95), (12.5, 1.2), (3.5, 1.2)]
    z = top + 4.6
    for i, (p, q) in enumerate(around(tower)):
        long = math.dist(p, q)
        holes = [(long / 2 - 1.5, long / 2 + 1.5, 4.6 + f * FLOOR, 7.6 + f * FLOOR) for f in range(6)] if i == 0 else []
        at = m.wall("stone", p, q, 0, z, holes, PALE, 0.25)
        for f, h in enumerate(holes):
            m.window(at, *h, style="grid", deep=0.25, trim=TRIM, sill=None, floor=f + 1, glass="ward")
    m.face("stone", [(*p, z) for p in tower], PALE)
    m.box("stone", 3.5, 12.5, 1.2, 4, top, z, PALE, skip="d")
    # The name, standing on the edge of the roof.
    y, z = 1.6, top + 1.0
    m.text("name", "MetroSouth Medical Center", 4.3, lambda u, v, o: (-15.8 + u, y - o - u * 0.016, z + 2.0 + v), WHITE, 0.3, "800")
    for k in range(13):
        x = -36 + k * 3.4
        m.box("metal", x - 0.05, x + 0.05, y + 0.3, y + 0.4, z - 0.4, z + 3.5, rgb("#8f9695"), skip="d")
    for h in (0.8, 3.0):
        m.box("metal", -36.5, 5.2, y + 0.24, y + 0.32, z + h, z + h + 0.08, rgb("#8f9695"))
    # Main entrance under the tower.
    m.box("trim", 1.5, 14.5, -6.4, 0.4, 3.5, 3.95, rgb("#f3f3ef"), bevel=0.05)
    for x in (2.2, 13.8):
        m.tube("metal", (x, -5.9, 0), (x, -5.9, 3.5), 0.13, sides=12, color=TRIM)
    # Lower blocks behind: the link, the second wing and the north block.
    block(m, [(-34, 19), (48, 19), (48, 40), (-34, 40)], 0, 2, first=0, fronts=(), bay=5)
    t2 = block(m, [(-32, 40), (48.5, 40), (48.5, 69), (-32, 69)], 0, 7, fronts=(3,), bay=4.2, tint=(0.97, 0.94, 0.9))
    rooftop(m, -20, 40, 46, 62, t2, 8)
    block(m, [(-98, 69), (-34, 69), (-34, 120), (-98, 120)], 0, 2, fronts=(0,), bay=4.4, tint=(0.94, 0.95, 0.97))
    emergency(m, -47, -27, 9.5, 2.4)
    return m
