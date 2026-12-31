"""The ambulance, the parked cars and the small map car. They point along +X."""

import math

from kit import WHITE, Model, rgb

GLASS = (0.2, 0.24, 0.27)


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def line(points, x):
    """Height at x on a side view given as (x, height) corners, eased between them."""
    for (a, p), (b, q) in zip(points, points[1:]):
        if x <= b:
            return p + (q - p) * max(0, (x - a) / (b - a))
    return points[-1][1]


def loft(m, stations, ring, pick, color):
    """Skin over a row of cross-sections. ring(x) gives half of one, from the sill up to the middle."""
    rows = [ring(x) for x in stations]
    n = len(rows[0])
    for side in (1, -1):
        verts = [(x, side * -y, z) for x, row in zip(stations, rows) for y, z in row]
        groups = {}
        for i in range(len(stations) - 1):
            for j in range(n - 1):
                f = (i * n + j, (i + 1) * n + j, (i + 1) * n + j + 1, i * n + j + 1)
                a, b, c, d = (verts[k] for k in f)
                if max(abs(b[0] - a[0]) + abs(b[2] - a[2]) + abs(b[1] - a[1]), 0) < 1e-6 and max(abs(c[0] - d[0]) + abs(c[2] - d[2]), 0) < 1e-6:
                    continue
                groups.setdefault(pick((stations[i] + stations[i + 1]) / 2, j, stations[i], stations[i + 1]), []).append(f if side > 0 else f[::-1])
        for (mat, tint), faces in groups.items():
            used = sorted({k for f in faces for k in f})
            at = {k: i for i, k in enumerate(used)}
            m.mesh(mat, [verts[k] for k in used], [tuple(at[k] for k in f) for f in faces], tint or color, None, True)


def wheel(name, r, w, rim=rgb("#c8ccce")):
    m = Model(name)
    seg = 28
    prof = [(r * 0.62, -w / 2), (r * 0.93, -w / 2), (r, -w / 2 + 0.03), (r, w / 2 - 0.03), (r * 0.93, w / 2), (r * 0.62, w / 2)]
    verts = [(p * math.cos(a), y, p * math.sin(a)) for p, y in prof for a in (2 * math.pi * k / seg for k in range(seg))]
    faces = [(i * seg + k, i * seg + (k + 1) % seg, (i + 1) * seg + (k + 1) % seg, (i + 1) * seg + k) for i in range(len(prof) - 1) for k in range(seg)]
    m.mesh("tire", verts, faces, WHITE, None, True)
    for s in (-1, 1):
        y = s * (w / 2 - 0.035)
        disc = [(r * 0.64 * math.cos(2 * math.pi * k / seg), y, r * 0.64 * math.sin(2 * math.pi * k / seg)) for k in range(seg)]
        m.face("dark", disc if s < 0 else disc[::-1], rgb("#3b3f41"))
        for k in range(5):
            a = 2 * math.pi * k / 5
            u, v = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
            q = [(u[0] * p + v[0] * o, y + s * 0.018, u[1] * p + v[1] * o) for p, o in ((r * 0.1, -0.05), (r * 0.62, -0.075), (r * 0.62, 0.075), (r * 0.1, 0.05))]
            m.face("chrome", q if s < 0 else q[::-1], rim)
        hub = [(r * 0.15 * math.cos(2 * math.pi * k / 12), y + s * 0.03, r * 0.15 * math.sin(2 * math.pi * k / 12)) for k in range(12)]
        m.face("chrome", hub if s < 0 else hub[::-1], rim)
        ringed = [(p * math.cos(a), y + s * 0.02, p * math.sin(a)) for p in (r * 0.57, r * 0.65) for a in (2 * math.pi * k / seg for k in range(seg))]
        m.mesh("chrome", ringed, [(k, (k + 1) % seg, seg + (k + 1) % seg, seg + k)[:: 1 if s < 0 else -1] for k in range(seg)], rim)
    return m


def car(name, spec, wheels=(-1.32, 1.36), r=0.335):
    """spec: length ends, half width, hood/boot line, and the four corners of the cabin."""
    m = Model(name)
    back, front, half = spec["ends"][0], spec["ends"][1], spec["half"]
    deck, belt = spec["deck"], spec["belt"]
    c0, c1, c2, c3 = spec["cabin"]  # rear glass foot, roof rear, roof front, windshield foot
    roof = spec["roof"]
    sill, arch = 0.2, r + 0.075

    def ends(x):
        """Plan view: corners rounded, sides nearly straight."""
        d = min((x - back) / 0.62, (front - x) / 0.72)
        return half * (0.80 + 0.20 * math.sqrt(max(0.0, 1 - (1 - min(1, d)) ** 2.4))) if d < 1 else half

    def low(x):
        z = sill + 0.10 * (1 - smooth(min((x - back) / 0.4, (front - x) / 0.4)))
        for w in wheels:
            if abs(x - w) < arch:
                z = max(z, r - 0.02 + math.sqrt(arch**2 - (x - w) ** 2))
        return z

    def body(x):
        w, b, t = ends(x), low(x), line(deck, x)
        shoulder = min(line(belt, x), t)
        nose = smooth(min((x - back) / 0.16, (front - x) / 0.2))
        t, shoulder = b + (t - b) * (0.45 + 0.55 * nose), b + (shoulder - b) * (0.4 + 0.6 * nose)
        mid = b + (shoulder - b) * 0.52
        return [(w * 0.95, b), (w * 0.985, b + (mid - b) * 0.5), (w, mid), (w * 0.985, shoulder - 0.02), (w * 0.955, shoulder + 0.012), (w * 0.86, t - 0.012 if t > shoulder else shoulder + 0.02), (w * 0.5, t + 0.022), (0, t + 0.03)]

    xs = {back, back + 0.04, back + 0.1, front - 0.03, front - 0.09, front, c0, c1, c2, c3}
    x = back
    while x < front:
        xs.add(round(x, 3))
        x += 0.045
    for w in wheels:
        for k in range(-6, 7):
            xs.add(round(w + arch * math.sin(k / 6 * math.pi / 2) * 0.9999, 4))
    xs = sorted(xs)
    loft(m, xs, body, lambda x, j, a, b: ("paint", None), WHITE)
    for x, s in ((back, -1), (front, 1)):  # close the ends
        row = body(x)
        ring = [(x, -y, z) for y, z in row] + [(x, y, z) for y, z in row[:-1][::-1]]
        m.face("paint", ring if s > 0 else ring[::-1], WHITE)
    # Dark under-body, so the arches read as holes.
    m.box("dark", back + 0.2, front - 0.2, -half * 0.86, half * 0.86, 0.19, 0.72, (0.03, 0.03, 0.03))

    def cabin(x):
        base = line(belt, x) + 0.0
        z = roof if c1 <= x <= c2 else base + (roof - base) * ((x - c0) / (c1 - c0) if x < c1 else (c3 - x) / (c3 - c2))
        z = max(z, base + 0.005) + (0.035 * math.sin(math.pi * (x - c1) / (c2 - c1)) if c1 < x < c2 else 0)
        k = (z - base) / (roof - base)
        w0, w1 = ends(x) * 0.925, ends(x) * (0.925 - 0.19 * k)
        return [(w0, base - 0.03), (w1 + (w0 - w1) * 0.12, base + (z - base) * 0.88), (w1 - 0.02, z - 0.02 * k), (w1 * 0.86, z + 0.012 * k), (w1 * 0.45, z + 0.03 * k), (0, z + 0.036 * k)]

    pillars = spec["pillars"]
    cx = sorted({c0, c1, c2, c3, *(c1 + (c2 - c1) * k / 8 for k in range(9)), *(p + o for p in pillars for o in (-0.045, 0.045)), *(c0 + (c1 - c0) * k / 3 for k in range(4)), *(c2 + (c3 - c2) * k / 4 for k in range(5))})

    def skin(x, j, a, b):
        if j == 0:
            if any(abs(x - p) < 0.045 for p in pillars):
                return ("paint", None) if spec.get("solid_pillars") else ("dark", (0.02, 0.02, 0.022))
            return ("car_glass", GLASS)
        if x < c1 or x > c2:
            return ("car_glass", GLASS) if j >= 3 else ("paint", None)
        return ("paint", None)

    loft(m, cx, cabin, skin, WHITE)
    # Lights, grille, plates, mirrors, door lines and handles.
    hz = line(deck, front - 0.35) - 0.13
    for s in (-1, 1):
        a, b = sorted((s * half * 0.50, s * half * 0.83))
        m.box("light_white", front - 0.30, front - 0.05, a, b, hz - 0.09, hz + 0.05, WHITE, bevel=0.03)
        a, b = sorted((s * half * 0.55, s * half * 0.84))
        tz = line(deck, back + 0.2) - 0.16
        m.box("light_red", back + 0.03, back + 0.24, a, b, tz - 0.1, tz + 0.08, WHITE, bevel=0.03)
        my = s * (half * 0.93)
        a, b = sorted((my, my + s * 0.19))
        m.box("paint", c3 - 0.42, c3 - 0.24, a, b, line(belt, c3 - 0.3) + 0.03, line(belt, c3 - 0.3) + 0.17, WHITE, bevel=0.035)
        for p in spec["doors"]:
            y = s * (half + 0.002)
            q = [(p - 0.007, y, 0.34), (p + 0.007, y, 0.34), (p + 0.007, y * 0.985, line(belt, p) - 0.02), (p - 0.007, y * 0.985, line(belt, p) - 0.02)]
            m.face("dark", q if s < 0 else q[::-1], (0.03, 0.03, 0.03))
        for p in spec["handles"]:
            a, b = sorted((s * half * 0.985, s * (half + 0.03)))
            m.box("chrome", p - 0.09, p + 0.09, a, b, line(belt, p) - 0.13, line(belt, p) - 0.09, rgb("#d0d3d4"))
    m.box("dark", front - 0.1, front - 0.012, -half * 0.44, half * 0.44, 0.36, hz + 0.02, (0.03, 0.03, 0.035), bevel=0.03)
    m.box("dark", front - 0.12, front + 0.004, -half * 0.7, half * 0.7, 0.235, 0.33, (0.05, 0.05, 0.055), bevel=0.02)
    m.box("trim", back - 0.006, back + 0.05, -0.17, 0.17, 0.52, 0.62, rgb("#f1f1ea"))
    m.box("dark", back + 0.0, back + 0.12, -half * 0.72, half * 0.72, 0.25, 0.36, (0.05, 0.05, 0.055), bevel=0.02)
    return m


def ambulance():
    """The box-on-a-van kind: cab in front, square patient box behind, light bars, one orange stripe."""
    m = Model("ambulance_body")
    van = {
        "ends": (0.3, 3.35), "half": 1.0, "roof": 2.12,
        "deck": [(0.3, 1.3), (2.05, 1.3), (2.9, 1.18), (3.25, 1.02), (3.35, 0.95)],
        "belt": [(0.3, 1.26), (2.05, 1.24), (3.35, 0.95)],
        "cabin": (0.32, 0.34, 1.35, 2.2), "pillars": (0.62,), "solid_pillars": True, "doors": (0.95, 2.0), "handles": (1.12,),
    }  # fmt: skip
    cab = car("cab", van, wheels=(2.32,), r=0.39)
    m.parts = cab.parts
    white, stripe = rgb("#fbfbf7"), rgb("#e8541c")
    x0, x1, h, z0, z1 = -3.3, 0.62, 1.14, 0.62, 2.95
    m.box("paint", x0, x1, -h, h, z0, z1, white, bevel=0.09)
    m.box("dark", x0 + 0.1, x1, -h + 0.12, h - 0.12, 0.3, z0, (0.05, 0.05, 0.05))
    m.box("chrome", x0 - 0.22, x0, -h + 0.05, h - 0.05, 0.42, 0.6, rgb("#b9bdbe"), bevel=0.03)
    for s in (-1, 1):
        y = s * (h + 0.004)
        flat = lambda a, b, c, d, mat, col, o=0.0: m.face(mat, [(a, y + s * o, c), (b, y + s * o, c), (b, y + s * o, d), (a, y + s * o, d)][:: 1 if s < 0 else -1], col)  # noqa: E731, B023
        flat(x0 + 0.1, x1 - 0.1, 1.28, 1.56, "decal", stripe)
        flat(x0 + 0.1, x1 - 0.1, 1.62, 1.67, "decal", stripe)
        flat(-1.62, -0.72, 1.86, 2.44, "car_glass", GLASS)
        for a in (-1.85, -0.5):  # side door
            flat(a - 0.01, a + 0.01, 0.8, 2.6, "dark", (0.2, 0.2, 0.2), 0.002)
        # Rear wheel arch.
        arc = [(-1.95 + 0.52 * math.cos(math.pi * k / 14), y + s * 0.003, 0.4 + 0.52 * math.sin(math.pi * k / 14)) for k in range(15)]
        m.face("dark", arc if s < 0 else arc[::-1], (0.04, 0.04, 0.04))
        turn = 1 if s < 0 else -1
        m.text("decal", "AMBULANCE", 0.36, lambda u, v, o, s=s, turn=turn: (-1.34 + turn * u, s * (h + 0.006 + o), 2.7 + v - 0.06), rgb("#c33d12"), 0.006, "800")
        for a in (x0 + 0.35, x1 - 0.75):
            p, q = sorted((s * (h - 0.01), s * (h + 0.05)))
            m.box("beacon", a, a + 0.38, p, q, z1 - 0.32, z1 - 0.16, WHITE)
        p, q = sorted((s * 0.5, s * 1.0))
        m.box("light_red", x0 - 0.03, x0 + 0.03, p + 0.1, q, 1.0, 1.22, WHITE, bevel=0.02)
        p, q = sorted((s * 0.08, s * 0.98))
        m.box("car_glass", x0 - 0.02, x0 + 0.02, p, q, 1.95, 2.5, GLASS)
    m.box("dark", x0 - 0.012, x0 + 0.01, -0.012, 0.012, 0.75, 2.7, (0.2, 0.2, 0.2))
    m.box("beacon", 0.62, 0.74, -0.9, 0.9, z1 - 0.34, z1 - 0.12, WHITE, bevel=0.02)
    m.box("beacon", 0.95, 1.2, -0.72, 0.72, 2.14, 2.3, WHITE, bevel=0.04)
    m.box("chrome", 3.3, 3.46, -0.92, 0.92, 0.42, 0.62, rgb("#c9cdce"), bevel=0.04)
    return m


def parked(name, length, half, roof, bonnet, cabin):
    """A parked car as it looks from a rooftop: body, windows, roof and wheels in about 300 triangles.

    cabin: where the windows start and end at the belt line, then where the roof starts and ends."""
    m = Model(name)
    back, front = -length / 2, length / 2
    b0, b1, r0, r1 = cabin
    belt = bonnet + 0.06
    # Each step along the car: position, height of the top edge, how wide it is there.
    line = [(back, belt - 0.22, 0.86), (back + 0.12, belt - 0.03, 0.95), (b0, belt, 1.0), (b1, bonnet, 1.0), (front - 0.35, bonnet - 0.12, 0.96), (front - 0.05, bonnet - 0.26, 0.88)]
    pts, faces = [], []
    for x, top, w in line:
        w *= half
        pts += [(x, -w * 0.95, 0.27), (x, -w, 0.58), (x, -w * 0.93, top), (x, w * 0.93, top), (x, w, 0.58), (x, w * 0.95, 0.27)]
    n = 6
    for i in range(len(line) - 1):
        faces += [(i * n + k, (i + 1) * n + k, (i + 1) * n + (k + 1) % n, i * n + (k + 1) % n) for k in range(n)]
    faces += [tuple(range(n)), tuple(reversed(range((len(line) - 1) * n, len(line) * n)))]
    m.mesh("paint", pts, faces, WHITE)
    low, high = half * 0.9, half * 0.72
    ring = [(b0, -low, belt - 0.01), (b1, -low, bonnet - 0.01), (b1, low, bonnet - 0.01), (b0, low, belt - 0.01), (r0, -high, roof - 0.05), (r1, -high, roof - 0.05), (r1, high, roof - 0.05), (r0, high, roof - 0.05)]
    m.mesh("glass", ring, [(k, (k + 1) % 4, 4 + (k + 1) % 4, 4 + k) for k in range(4)], WHITE)
    m.box("paint", r0 - 0.06, r1 + 0.06, -high - 0.03, high + 0.03, roof - 0.07, roof, WHITE, bevel=0.03)
    for x in (back + length * 0.19, front - length * 0.19):
        for y in (-1, 1):
            m.tube("tire", (x, y * (half - 0.2), 0.33), (x, y * (half + 0.015), 0.33), 0.33, sides=10)
    for y in (-1, 1):
        lamp = (y * half * 0.72 - 0.17, y * half * 0.72 + 0.17)
        m.box("light_white", front - 0.12, front - 0.03, *lamp, 0.5, 0.63)
        m.box("light_red", back - 0.02, back + 0.05, *lamp, 0.62, 0.76)
    return m


def map_car():
    """Seen from high up, so a few clean shapes do the job. Points along +X, about 4 units long."""
    m = Model("map_car")
    dark = rgb("#1d2a35")
    m.box("map_paint", -2.0, 2.0, -0.92, 0.92, 0.28, 1.02, WHITE, bevel=0.2)
    lower, upper = [(-1.55, -0.82), (0.95, -0.82), (0.95, 0.82), (-1.55, 0.82)], [(-1.2, -0.68), (0.35, -0.68), (0.35, 0.68), (-1.2, 0.68)]
    pts = [(x, y, 1.0) for x, y in lower] + [(x, y, 1.62) for x, y in upper]
    m.mesh("map_dark", pts, [(k, (k + 1) % 4, 4 + (k + 1) % 4, 4 + k) for k in range(4)], dark)
    m.box("map_paint", -1.24, 0.39, -0.71, 0.71, 1.58, 1.72, WHITE, bevel=0.05)
    for x in (-1.2, 1.22):
        for y in (-0.86, 0.86):
            m.tube("map_dark", (x, y - 0.12, 0.38), (x, y + 0.12, 0.38), 0.38, sides=10, color=dark)
    return m


def fleet(empty):
    """The ambulance at the door, three parked cars, and the small car that stands for 100 people on the map."""
    root = empty("ambulance")
    ambulance().build(root)
    for k, (x, s) in enumerate((x, s) for x in (-1.95, 2.32) for s in (-1, 1)):
        wheel(f"ambulance_wheel_{k}", 0.39, 0.26).build(root, (x, s * 0.93, 0.39))
    parked("sedan", 4.6, 0.9, 1.44, 0.92, (-1.55, 0.95, -0.95, 0.15)).build()
    parked("suv", 4.6, 0.95, 1.72, 1.04, (-2.1, 1.0, -1.85, 0.3)).build()
    parked("hatch", 4.1, 0.88, 1.48, 0.92, (-1.85, 0.95, -1.45, 0.2)).build()
    map_car().build()
