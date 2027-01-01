import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import type { CityData } from "../src/shared/load.ts";
import { Streets, streetUniforms } from "../src/world/streets.ts";

const file = (key: string, name: string) => readFileSync(new URL(`../public/data/${key}/${name}`, import.meta.url));

test("a click finds the closest street that has a drive time, in every city", () => {
  for (const key of ["chicago", "sf", "houston", "fresno", "nyc"]) {
    const meta = JSON.parse(file(key, "city.json").toString()), road = gunzipSync(file(key, "roads.bin.gz")), rows = road.length / 32;
    const streets = new Streets({ meta, roads: road.buffer.slice(road.byteOffset, road.byteOffset + road.length) } as CityData, streetUniforms());
    const ends = (i: number) => [0, 2, 4, 6].map((o) => road.readInt16LE(i * 32 + o) * meta.unit), never = (i: number) => road.readUInt16LE(i * 32 + 8) === 65535;
    /** Read here on its own, without the grid: every street that can be driven, and how far it is from the point. */
    const closest = (x: number, y: number) => {
      let best = Infinity, row = -1, along = 0;
      for (let i = 0; i < rows; i++) {
        const [ax, ay, bx, by] = ends(i), long = (bx - ax) ** 2 + (by - ay) ** 2, k = long ? Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long)) : 0, d = Math.hypot(ax + (bx - ax) * k - x, ay + (by - ay) * k - y);
        if (d < best && !never(i)) { best = d; row = i; along = k; }
      }
      return { far: best, minutes: (road.readUInt16LE(row * 32 + 8) * (1 - along) + road.readUInt16LE(row * 32 + 16) * along) / 100 };
    };
    const cut = Array.from({ length: rows }, (_, i) => i).filter(never), some = Array.from({ length: 25 }, (_, n) => Math.floor((n * rows) / 25));
    for (const i of [...cut.slice(0, 25), ...some]) {
      const [ax, ay, bx, by] = ends(i), x = (ax + bx) / 2 + 7, y = (ay + by) / 2 - 11, got = streets.nearest(x, y, []), want = closest(x, y);
      if (want.far >= 160) { assert.equal(got, null, `${key}: a street ${Math.round(want.far)} m away was picked`); continue; }
      assert.ok(got && Math.abs(Math.hypot(got.x - x, got.y - y) - want.far) < 0.01 && got.minutes < 600, `${key}: ${JSON.stringify([got, want])}`);
      assert.ok(Math.abs(got.minutes - want.minutes) < 0.01, `${key}: ${JSON.stringify([got, want])}`);
    }
  }
});
