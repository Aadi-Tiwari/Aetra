import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { glide } from "../src/shared/numbers.ts";
import { type DrivesFile, lineFor, placeAt, type Plan, usualMinutes } from "../src/shared/drives.ts";

const file = JSON.parse(readFileSync(new URL("../public/data/drives.json", import.meta.url), "utf8")) as DrivesFile;
const arrivedBy = (file: DrivesFile, plan: Plan, minute: number) => file.cars.filter((car) => usualMinutes(file, lineFor(car, plan)) <= minute).length;
const averageFor = (file: DrivesFile, plan: Plan) => file.cars.reduce((s, car) => s + usualMinutes(file, lineFor(car, plan)), 0) / file.cars.length;

test("one car for every 100 of the 68,556 people", () => {
  assert.equal(file.people, 100);
  assert.equal(file.cars.length, Math.round(68556 / 100));
  assert.equal(file.hospitals[0].name, "MetroSouth Medical Center");
});

test("the cars' averages match the 9 and 14 minutes on the page", () => {
  assert.equal(Math.round(averageFor(file, "open")), 9);
  assert.equal(Math.round(averageFor(file, "closed")), 14);
});

test("no car gets there sooner after the closure, and an emergency center never makes it worse", () => {
  for (const car of file.cars) {
    const [open, closed, center] = (["open", "closed", "center"] as const).map((plan) => usualMinutes(file, lineFor(car, plan)));
    assert.ok(closed >= open - 0.02);
    assert.ok(center <= closed + 0.02);
  }
});

test("the counts said out loud on the map section", () => {
  assert.equal(arrivedBy(file, "open", 10), 415);
  assert.equal(arrivedBy(file, "closed", 10), 1);
});

test("a car starts at home and ends at the hospital it was sent to", () => {
  for (const car of file.cars.slice(0, 200)) {
    const line = lineFor(car, "closed"), end = placeAt(file, line, 99), goal = file.hospitals[car[0]];
    assert.deepEqual([placeAt(file, line, 0).x, placeAt(file, line, 0).y], [line[0], line[1]]);
    assert.ok(end.done && Math.hypot(end.x - goal.x, end.y - goal.y) < 600, `${goal.name}: ${Math.hypot(end.x - goal.x, end.y - goal.y)}`);
  }
});

test("the camera's curve goes through its points, never past them, and never jerks", () => {
  const x = [0, 100, 300, 350, 900, 1000], v = [5, 5, 9, 20, 20, 3], at = (y: number) => {
    let i = 0;
    while (i < x.length - 2 && x[i + 1] <= y) i++;
    const near = [i - 1, i, i + 1, i + 2].map((j) => Math.min(x.length - 1, Math.max(0, j)));
    return glide(near.map((j) => x[j]), near.map((j) => v[j]), y);
  };
  x.forEach((p, i) => assert.ok(Math.abs(at(p) - v[i]) < 1e-9));
  for (let y = 1; y < 999; y++) {
    const i = x.findLastIndex((p) => p <= y), low = Math.min(v[i], v[i + 1]), high = Math.max(v[i], v[i + 1]);
    assert.ok(at(y) >= low - 1e-9 && at(y) <= high + 1e-9, `past a point at ${y}`);
    assert.ok(Math.abs(at(y + 1) - 2 * at(y) + at(y - 1)) < 0.05, `a jerk at ${y}`);
  }
});

test("the bus and train minutes on the page and in the README", () => {
  assert.equal(file.bus.length, file.cars.length);
  const both = file.bus.filter((trip): trip is [number, number] => trip[0] !== null && trip[1] !== null), mean = (i: 0 | 1) => both.reduce((s, trip) => s + trip[i], 0) / both.length;
  assert.equal(both.length, 676);
  assert.equal(Math.round(mean(0)), 28);
  assert.equal(Math.round(mean(1)), 40);
  assert.ok(both.every(([open, closed]) => open > 0 && closed < 180));
});
