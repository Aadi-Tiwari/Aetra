import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { closest, hospitalsInView, indexOf, type Meta, openCity, outcome, recovery, RISK, stillOver } from "../src/shared/model.ts";
import { about } from "../src/shared/numbers.ts";
import { seconds, talk } from "../src/shared/talk.ts";

const load = (key: string) => openCity(JSON.parse(readFileSync(new URL(`../public/data/${key}/city.json`, import.meta.url), "utf8")) as Meta);
const chicago = load("chicago");
const metro = indexOf(chicago, "metrosouth");
const west = openCity(JSON.parse(readFileSync(new URL("../src/shared/west-suburban.json", import.meta.url), "utf8")) as Meta);

test("MetroSouth story numbers match what the page says", () => {
  const r = outcome(chicago, [metro], { traffic: chicago.traffic });
  assert.equal(r.people, 68556);
  assert.equal(Math.round(r.before), 9);
  assert.equal(Math.round(r.after), 14);
  assert.equal(r.over(8), 20311);
  const blue = r.towns.find((t) => t.name === "Blue Island");
  assert.ok(blue);
  assert.equal(blue.people, 20311);
  assert.ok(blue.added > 8);
  assert.ok(r.rows.filter((t) => t.town === "Blue Island").every((t) => t.added >= 8));
});

test("the health numbers on the page and in the README", () => {
  const r = outcome(chicago, [metro], { traffic: chicago.traffic });
  assert.deepEqual([r.heart, r.stroke, r.asthma, r.noRide].map(about), ["3,200", "2,300", "6,000", "7,000"]);
  assert.equal(about(r.noCar), "3,500");
  assert.equal(r.over(10), 9193);
  /* The counts are for adults, so they can never be more than everyone who lives there. */
  assert.ok(r.rows.every((t) => [t.heart, t.stroke, t.asthma, t.noRide].every((n) => !n || (n > 0 && n < t.people))));
});

test("the three hospitals the fire chief named are the model's top three", () => {
  const top = outcome(chicago, [metro]).next.slice(0, 3);
  assert.deepEqual(top.map((h) => h.name).sort(), ["Ingalls Memorial Hospital", "Little Company of Mary", "Roseland Community Hospital"]);
  assert.equal(Math.round(top.reduce((s, h) => s + h.share, 0) * 100), 92);
});

test("groups add up to the total", () => {
  const r = outcome(chicago, [metro]);
  for (const list of [r.next, r.towns]) assert.equal(list.reduce((s, g) => s + g.people, 0), r.people);
});

test("closing a hospital never makes anyone closer", () => {
  for (const key of ["chicago", "sf", "houston", "fresno", "nyc"]) {
    const city = load(key), gone = key === "chicago" ? [metro] : [];
    for (const h of hospitalsInView(city, gone)) {
      for (const row of outcome(city, [h.index], { gone }).rows) assert.ok(row.added >= 0);
    }
  }
});

test("closing two hospitals affects at least as many people as either one", () => {
  const city = load("houston"), [a, b] = hospitalsInView(city);
  const one = outcome(city, [a.index]).people, two = outcome(city, [b.index]).people;
  assert.equal(outcome(city, [a.index, b.index]).people, one + two);
});

test("four closures are refused instead of answered wrongly", () => {
  const city = load("sf"), four = hospitalsInView(city).map((h) => h.index).slice(0, 4);
  assert.equal(four.length, 4);
  assert.throws(() => outcome(city, four));
  assert.doesNotThrow(() => outcome(city, four.slice(0, 3)));
});

test("the next open hospital is used when closer ones are closed", () => {
  const t = { h1: 4, h2: 7, h3: 9, h4: 2, t1: 1, t2: 2, t3: 3, t4: 5 };
  assert.deepEqual(closest(t, []), [4, 1]);
  assert.deepEqual(closest(t, [4]), [7, 2]);
  assert.deepEqual(closest(t, [7, 4]), [9, 3]);
  assert.deepEqual(closest(t, [7, 9, 4]), [2, 5]);
});

test("a clinic next door gives back most of the time, a far one gives none", () => {
  const shares = chicago.sites.map((s) => recovery(chicago, [metro], s, { traffic: chicago.traffic }));
  assert.ok(Math.max(...shares) > 0.9 && Math.max(...shares) <= 1);
  assert.ok(Math.min(...shares) < 0.01 && Math.min(...shares) >= 0);
});

test("clinics are listed most useful first, and the top five have street data", () => {
  const shares = chicago.sites.map((s) => recovery(chicago, [metro], s, { traffic: chicago.traffic }));
  assert.deepEqual(shares, [...shares].sort((a, b) => b - a));
  assert.ok(shares[4] > 0.1);
});

test("usual traffic is slower than the state's table for all eight hospitals", () => {
  const { traffic } = chicago;
  assert.ok(traffic);
  assert.equal(chicago.routes.length, 8);
  for (const r of chicago.routes) assert.ok(traffic.start + traffic.slope * r.clear_minutes > r.state_minutes);
});

test("who still loses ten minutes with an emergency center at each health center", () => {
  const five = chicago.sites.slice(0, 5), left = (m: number) => five.map((s) => stillOver(chicago, [metro], s, m, { traffic: chicago.traffic }));
  assert.deepEqual(left(RISK), [0, 0, 0, 0, 9193]);
  assert.deepEqual(left(5).slice(0, 3), [0, 0, 22332]);
  /* Counted here on its own: people whose drive stays ten minutes longer than it was, with the health center as one more place to go. */
  const { slope } = chicago.traffic!, by = (i: number) => chicago.tracts.reduce((sum, t, n) => sum + (t.h1 === metro && (Math.min(t.t2, five[i].minutes[n] ?? 999) - t.t1) * slope >= RISK ? t.people : 0), 0);
  assert.deepEqual(five.map((_, i) => by(i)), left(RISK));
});

test("West Suburban's numbers, worked out like every other closure", () => {
  const r = outcome(west, [0]);
  assert.equal(west.hospitals[0].name, "West Suburban Medical Center");
  assert.equal(r.people, 75430);
  assert.deepEqual([r.before, r.after].map((n) => n.toFixed(1)), ["4.0", "6.4"]);
  assert.deepEqual(r.next.map((n) => [n.name, n.people]), [["Loretto Hospital", 51464], ["Community First Medical Center", 9956], ["Rush Oak Park Hospital", 8221], ["Loyola Gottlieb Memorial Hospital", 5789]]);
  assert.ok(!west.hospitals.some((h) => h.id === "metrosouth"), "MetroSouth was closed long before 2026");
  /* The same people live in the Chicago file, which has never heard of West Suburban. */
  for (const t of west.tracts) assert.equal(chicago.tracts.find((c) => c.id === t.id)?.people, t.people);
  assert.ok(r.heart > 0 && r.stroke > 0 && r.noRide > 0 && r.households > 0);
});

test("what to say fits in three minutes for every hospital, and uses its own numbers", () => {
  const own = "x ".repeat(90).trim();
  for (const key of ["chicago", "sf", "houston", "fresno", "nyc"]) {
    const city = load(key), gone = key === "chicago" ? [metro] : [];
    for (const h of hospitalsInView(city, gone).filter((h) => h.people)) {
      const result = outcome(city, [h.index], { gone, traffic: city.traffic }), words = talk({ city, closed: [h.index], result }, own);
      assert.ok(seconds(words) < 180, `${h.name} takes ${seconds(words)} seconds`);
      assert.ok(words.join(" ").includes(result.people.toLocaleString("en-US")) && !/undefined|NaN|null/.test(words.join(" ")), h.name);
    }
  }
  const real = talk({ city: chicago, closed: [metro], result: outcome(chicago, [metro], { traffic: chicago.traffic }), real: "metrosouth" }).join(" ");
  for (const f of ["68,556", "9,193", "nobody would lose 10 minutes or more"]) assert.ok(real.includes(f), f);
});
