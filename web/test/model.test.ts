import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { closest, hospitalsInView, indexOf, mainTowns, type Meta, openCity, outcome, recovery, RISK, stillOver, withParts } from "../src/shared/model.ts";
import { about, step } from "../src/shared/numbers.ts";
import { average, drive, seconds, type Street, talk } from "../src/shared/talk.ts";
import { CITIES, facing, START } from "../src/tool/cities.ts";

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

test("the three hospitals the newspaper named are the model's top three", () => {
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

test("a hospital's own emergency department at another address closes with it", () => {
  const city = load("nyc"), main = indexOf(city, "ny1305"), part = indexOf(city, "ny15518");
  assert.equal(city.hospitals[part].name, "Maimonides Health Bay Ridge Emergency Department");
  assert.deepEqual([withParts(city, main), withParts(city, part)], [[main, part], [part]]);
  const both = outcome(city, withParts(city, main));
  assert.equal(both.people, outcome(city, [main]).people + outcome(city, [part]).people);
  assert.ok(both.next.every((n) => ![main, part].some((i) => city.hospitals[i].name === n.name)));
});

test("places have the names people use", () => {
  for (const key of ["chicago", "sf", "houston", "fresno", "nyc"]) for (const t of load(key).tracts) assert.doesNotMatch(`${t.area} ${t.town}`, /Community (?:Board|District)|Historic|undefined/);
  /* These towns have no outline in the map data, so their names come from the Census. */
  for (const [key, towns] of [["chicago", ["Worth", "Oak Park"]], ["houston", ["Pasadena", "Baytown"]], ["fresno", ["Sanger", "Kerman"]]] as const) for (const town of towns) assert.ok(load(key).tracts.some((t) => t.town === town), town);
});

test("the table keeps the places that lose the most time", () => {
  const houston = load("houston"), joseph = outcome(houston, [houston.hospitals.findIndex((h) => h.name.startsWith("St. Joseph"))]);
  const palos = outcome(chicago, [chicago.hospitals.findIndex((h) => h.name === "Palos Hospital")], { traffic: chicago.traffic });
  /* Most people there live in parts of Houston that have no neighborhood name on the map. */
  assert.ok(mainTowns(joseph.towns, 8).reduce((s, t) => s + t.people, 0) > joseph.people * 0.85);
  /* A small place that loses 14 minutes stays in the list, and stays at the top of it. */
  assert.equal(mainTowns(palos.towns, 8)[0].name, "Palos Park");
  for (const { towns } of [joseph, palos]) {
    const shown = mainTowns(towns, 8);
    assert.equal(shown.length, 8);
    assert.deepEqual(shown, [...shown].sort((a, b) => b.added - a.added));
  }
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
      const closed = withParts(city, h.index), result = outcome(city, closed, { gone, traffic: city.traffic }), street = { before: 11, after: 24, next: result.next[0].name }, words = talk({ city, closed, result, street }, own);
      assert.ok(seconds(words) < 180, `${h.name} takes ${seconds(words)} seconds`);
      assert.ok(words.join(" ").includes(result.people.toLocaleString("en-US")) && !/undefined|NaN|null/.test(words.join(" ")), h.name);
      /* Nobody is counted as 0, and no number changes into itself. */
      assert.doesNotMatch(words.join(" "), /\b(?:about|roughly) 0\b|(?<![\d.])1 minutes|from ([\d.]+) to \1 minutes/i, h.name);
      /* The average never changes by more, or by less, than every place on the page does. */
      const [a, b] = average(result).map(Number), places = result.towns.map((t) => t.added), slack = average(result)[0].includes(".") ? 0.11 : 0;
      assert.ok(slack ? b - a >= Math.min(...places) - slack && b - a <= Math.max(...places) + slack : places.some((p) => step(p) <= b - a) && places.some((p) => step(p) >= b - a), `${h.name}: ${a} to ${b}`);
    }
  }
  const real = talk({ city: chicago, closed: [metro], result: outcome(chicago, [metro], { traffic: chicago.traffic }), real: "metrosouth" }).join(" ");
  for (const f of ["68,556", "9,193", "nobody would lose 10 minutes or more"]) assert.ok(real.includes(f), f);
});

test("an average drive that stays in the same minute is not called a change", () => {
  const one = (before: number, after: number) => ({ before, after, towns: [{ name: "Worth", people: 1, share: 1, added: after - before }] });
  assert.deepEqual([one(2.6, 3.4), one(0.6, 1.2), one(5.7, 9.7)].map((r) => drive(r, false)), ["would stay at about 3 minutes", "would stay at about 1 minute", "would go from 6 to 10 minutes"]);
  assert.equal(drive(one(8.8, 14.1), true), "went from 9 to 14 minutes");
  /* Whole minutes would say 1 minute more here, next to a table that says under 1 or 2. */
  assert.deepEqual([one(2.07, 2.74), one(6.54, 8.46)].map((r) => drive(r, false)), ["would go from 2.1 to 2.7 minutes", "would go from 6.5 to 8.5 minutes"]);
});

test("a visitor's own street is in what they say, with its own minutes and hospital", () => {
  const closure = { city: chicago, closed: [metro], result: outcome(chicago, [metro], { traffic: chicago.traffic }), real: "metrosouth" as const }, next = "Ingalls Memorial Hospital";
  const said = (street?: Street, more = {}) => talk({ ...closure, street, ...more }, "My mother lives here.")[0];
  assert.equal(said(), "My name is [your name] and I live in [your town]. My mother lives here.");
  assert.equal(said({ before: 5.6, after: 16.4, next }), "My name is [your name] and I live in [your town]. From my street, the drive to the closest emergency room went from 6 to 16 minutes. The closest one is now Ingalls Memorial Hospital. My mother lives here.");
  assert.match(said({ before: 5.6, after: 16.4, next }, { real: undefined }), /would go from 6 to 16 minutes\. The closest one would be Ingalls Memorial Hospital\./);
  /* A street that loses nothing, or less than the page can show, must not claim a loss. */
  for (const after of [7.6, 7.9]) assert.match(said({ before: 7.6, after, next }), /From my street, the closest emergency room is still about 8 minutes away\. My mother/);
  assert.match(said({ before: 1.2, after: 1.2, next }, { real: undefined }), /would still be about 1 minute away\./);
});

test("every hospital is seen with map in front of it", () => {
  const turned: string[] = [];
  for (const [key] of CITIES) {
    const city = load(key), { id, turn } = START[key], { half } = city;
    assert.equal(facing(city.hospitals[indexOf(city, id)], half, turn), turn, `${key}: the first hospital is seen from the city's own side`);
    for (const h of hospitalsInView(city).filter((h) => h.people)) {
      const side = facing(h, half, turn), a = (side * Math.PI) / 180;
      if (side !== turn) turned.push(h.name);
      assert.ok(Math.max(Math.abs(h.x + 2900 * Math.sin(a)), Math.abs(h.y - 2900 * Math.cos(a))) < half, `${h.name}: the map ends in front of it`);
    }
  }
  assert.equal(turned.length, 10);
  assert.ok(turned.includes("Staten Island University Hospital North"));
});
