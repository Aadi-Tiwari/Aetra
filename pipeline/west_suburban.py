"""The maps and the numbers for West Suburban Medical Center, which stopped taking emergency patients in March 2026.

Same streets, people, hospitals and health estimates as the rest of the Chicago data. Oak Park is outside the 3D city,
so its maps are flat pictures. The numbers use the same layout as city.json, so the site works out both closures with
the same code. Run after build.py and health.py: uv run --group geo --with pillow python ../pipeline/west_suburban.py
"""

import json

import numpy as np
from build import ROOT, Region, nearest4, sites, times
from PIL import Image, ImageDraw, ImageFont
from scipy.spatial import cKDTree

PLACE = (-87.7757, 41.8913)  # 3 Erie Court, Oak Park
KM = np.array([111.2 * np.cos(np.radians(PLACE[1])), 111.2])
SMOOTH = 3  # drawn this much larger and shrunk
PAPER, STREET, INK = (241, 246, 250), (203, 215, 224), (16, 24, 32)
LOW, HIGH = np.array([240, 150, 140]), np.array([184, 26, 18])
# On the dark front page, more minutes are brighter.
NIGHT = {"paper": (11, 20, 28), "street": (43, 60, 76), "low": np.array([112, 38, 36]), "high": np.array([255, 78, 62])}
DAY = {"paper": PAPER, "street": STREET, "low": LOW, "high": HIGH}
# The city tracts here start with the number of their community area. Checked against the city's map and the Census.
AREAS = {"1703119": ("Chicago", "Belmont Cragin"), "1703125": ("Chicago", "Austin"), "1703181": ("Oak Park", "")}


def draw(region, lost, across, size, middle=(0, 0), names=(), look=DAY):
    """The streets in a picture `across` km wide, red where an emergency room is now farther away."""
    w, h = size[0] * SMOOTH, size[1] * SMOOTH

    def at(lonlat):
        d = ((np.asarray(lonlat) - PLACE) * KM - middle) / across
        return np.stack([(d[..., 0] + 0.5) * w, h / 2 - d[..., 1] * w], -1)

    image = Image.new("RGB", (w, h), look["paper"])
    pen = ImageDraw.Draw(image)
    ends = region.edges[:, :2].astype(int)
    xy = at(region.coords)[ends]
    added = lost[ends].mean(1)
    seen = ((xy > -50) & (xy < (w + 50, h + 50))).all((1, 2))
    thin = 4 * (13.2 / across) * (size[0] / 1100)
    for i in np.flatnonzero(seen)[np.argsort(added[seen])]:
        k = min(1, added[i] / 4)
        gray = added[i] < 0.25
        colour = look["street"] if gray else tuple((look["low"] + (look["high"] - look["low"]) * k).astype(int))
        pen.line([tuple(p) for p in xy[i]], fill=colour, width=max(2, round(thin if gray else thin * (1.5 + k))))
    font = ImageFont.load_default(26 * SMOOTH)
    for name, place, shut in names:
        x, y = at(place)
        r = 9 * SMOOTH
        pen.rectangle([x - r, y - r, x + r, y + r], fill=INK if shut else (17, 90, 168), outline="white", width=2 * SMOOTH)
        pen.text((x + 18 * SMOOTH, y), name, font=font, fill=INK, anchor="lm", stroke_width=5 * SMOOTH, stroke_fill=PAPER)
    return image.resize(size, Image.LANCZOS)


def main():
    region = Region("chicago")
    open_now = [h for h in sites("chicago", region) if h["id"] != "metrosouth"]
    _, node = cKDTree(region.coords * KM).query(np.array(PLACE) * KM)
    hospitals = [{"id": "west-suburban", "name": "West Suburban Medical Center", "lon": PLACE[0], "lat": PLACE[1], "node": int(node)}, *open_now]
    minutes = times(region, [h["node"] for h in hospitals])
    before, after = minutes.min(0), minutes[1:].min(0)
    reached = np.isfinite(after)
    lost = np.where(reached, after, 0) - np.where(reached, before, 0)
    t4, i4 = nearest4(minutes)

    # People, homes and health estimates are already in the Chicago file.
    known = {t[0]: t for t in json.loads((ROOT / "web/public/data/chicago/city.json").read_text(encoding="utf-8"))["tracts"]}
    tracts = []
    for t in region.tracts:
        n = t["node"]
        if i4[0, n] != 0:
            continue
        row = known[t["id"]]
        tracts.append([*row[:4], *(round(float(v), 2) for v in t4[:, n]), *(int(v) for v in i4[:, n]), *AREAS[t["id"][:7]], *row[14:]])

    public, edge = ROOT / "web" / "public", 13.2
    draw(region, lost, edge, (1100, 1100), look=NIGHT).save(public / "west-suburban.webp", quality=82)
    short = {"Loretto Hospital": "Loretto", "Rush Oak Park Hospital": "Rush Oak Park", "Community First Medical Center": "Community First", "Loyola Gottlieb Memorial Hospital": "Gottlieb", "Humboldt Park Health": "Humboldt Park", "Loyola University Medical Center": "Loyola"}
    names = [("West Suburban, closed", PLACE, True), *((short[h["name"]], (h["lon"], h["lat"]), False) for h in open_now if h["name"] in short)]
    draw(region, lost, 23, (1424, 510), (0, 0.65), names).save(public / "west-suburban-map.webp", quality=84)

    # Where each hospital sits on the square map, in percent from the left and the top.
    spots = []
    for i, h in enumerate(hospitals):
        d = (np.array([h["lon"], h["lat"]]) - PLACE) * KM / edge
        if np.abs(d).max() < 0.47:
            spots.append({"hospital": i, "left": round(float(50 + d[0] * 100), 1), "top": round(float(50 - d[1] * 100), 1)})
    out = {
        "key": "west-suburban",
        "county": region.meta["region"],
        "hospitals": [{"id": h["id"], "name": h["name"]} for h in hospitals],
        "tracts": tracts,
        "spots": spots,
    }
    (ROOT / "web" / "src" / "shared" / "west-suburban.json").write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False) + "\n", encoding="utf-8")
    people = sum(t[1] for t in tracts)
    print(people, "people,", round(sum(t[1] * t[4] for t in tracts) / people, 1), "to", round(sum(t[1] * t[5] for t in tracts) / people, 1), "minutes")


if __name__ == "__main__":
    main()
