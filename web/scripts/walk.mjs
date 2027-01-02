/* Goes through the built site like a visitor and stops on anything broken.
   Usage: PW=<path to playwright-core> node scripts/walk.mjs http://localhost:5191/ [front] [still] [phone] [between] [tool] [flat] [scroll] */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { gunzipSync } from "node:zlib";
const { chromium } = createRequire(import.meta.url)(process.env.PW);
const front = process.argv[2], tools = `${front}try.html`;
const browser = await chromium.launch({ channel: "msedge", headless: true, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const problems = [], done = (name) => console.log("ok", name);

async function open(url, options, from = browser) {
  const context = await from.newContext(options), page = await context.newPage();
  page.on("console", (m) => { if (m.type() === "error") problems.push(m.text()); });
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("response", (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });
  await page.goto(url);
  await page.waitForFunction("window.ready", null, { timeout: 45000 });
  return page;
}
const fact = (page, name) => page.evaluate((n) => window.show.facts.now[n], name);
const until = (page, test, arg, what) => page.waitForFunction(test, arg, { timeout: 9000 }).catch(() => { throw new Error(`never happened: ${what}`); });

/** Scrolls to a point inside a part of the page and waits until the page agrees it is there. */
async function go(page, scene, at = 0.5) {
  await page.evaluate(([s, a]) => scrollTo({ top: window.show.place(s, a), behavior: "instant" }), [scene, at]);
  await until(page, (s) => window.show.facts.now.scene === s, scene, `arriving at ${scene}`);
}

/** The drives file, counted here on its own, so the page is not checked against itself. */
const drives = JSON.parse(readFileSync(new URL("../public/data/drives.json", import.meta.url), "utf8"));

const SCENES = ["hero", "care", "home", "fix", "checks", "again", "hearing", "cities", "limits", "end"];
const OPENING = "See who loses emergency care when a hospital closes", AFTER = "68,556 people lost their closest emergency room";
const HEADS = { hero: OPENING, care: "Why minutes matter", home: "One home, two trips to the ER", fix: "Bring emergency care back", checks: "The state's report said 12 minutes. It takes about 17.", again: "It happened again in March 2026", hearing: "Bring one page to the hearing", cities: "Five cities to try", limits: "What it can't tell you", end: "Is a hospital near you closing?" };
const ON_THE_MAP = ["home", "fix"], LIGHT = ["cities", "limits"];
const heading = (page, scene) => page.locator(`[data-scene=${scene}] :is(h1, h2)`).first().evaluate((h) => h.getAttribute("aria-label") ?? h.textContent.trim());

async function facts(page) {
  assert.equal(await heading(page, "hero"), OPENING);
  const text = await page.evaluate(() => document.querySelector("main").textContent);
  for (const f of ["1.9 minutes", "80% of routes", "three minutes", "In an emergency, call 911"]) assert.ok(text.includes(f), `${f} missing`);
  assert.match(await page.textContent("footer"), /© OpenStreetMap contributors.*© Cook County.*illustrations made with AI/, "the credits the licenses ask for");
  /* Nobody may take a film for real footage. */
  assert.deepEqual(await page.$$eval(".film", (all) => all.map((f) => f.querySelector(".made").textContent)), ["Illustration made with AI from our 3D model", "Illustration made with AI", "Illustration made with AI", "Illustration made with AI from our 3D model"]);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "the page scrolls sideways");
  for (const link of await page.$$eval("a[href*='#']", (all) => all.filter((a) => a.host === location.host && a.pathname === location.pathname).map((a) => a.hash))) assert.ok(await page.$(link), `${link} goes nowhere`);
}

/** The two films that the scroll position plays: they stand where the page stands, forwards and backwards. With less motion there are two pictures. */
async function films(page, moving) {
  for (const [scene, late] of [["hero", 0.8], ["end", 0.95]]) {
    const film = page.locator(`[data-scene=${scene}] .film`), look = async () => (await film.screenshot()).toString("base64");
    await go(page, scene, 0);
    if (moving) {
      await page.waitForFunction((s) => document.querySelector(`[data-scene=${s}] video`)?.readyState >= 2, scene, { timeout: 30000 });
      const at = () => film.locator("video").evaluate((v) => v.currentTime / v.duration), settled = (low, high, what) => until(page, ([s, low, high]) => { const v = document.querySelector(`[data-scene=${s}] video`), t = v.currentTime / v.duration; return v.paused && !v.seeking && t >= low && t <= high; }, [scene, low, high], `${scene}: the film ${what}`);
      await settled(0, 0.03, "at its start");
      const first = await look();
      await go(page, scene, late / 2);
      await settled(0.3, 0.75, "halfway");
      const middle = await at();
      await go(page, scene, late);
      await settled(0.97, 1, "at its end");
      assert.notEqual(await look(), first, `${scene}: the film shows the same picture at both ends`);
      await go(page, scene, late / 2);
      await settled(middle - 0.03, middle + 0.03, "back where it was halfway");
      await go(page, scene, 0);
      await settled(0, 0.03, "back at its start");
    } else {
      assert.equal(await film.locator("video").count(), 0, `${scene}: a film with less motion`);
      const first = await look();
      await go(page, scene, late);
      await until(page, (s) => { const i = document.querySelectorAll(`[data-scene=${s}] .film img`)[1]; return i.complete && i.naturalWidth > 0 && !i.classList.contains("off"); }, scene, `${scene}: the second picture`);
      assert.notEqual(await look(), first, `${scene}: both pictures are the same`);
      await go(page, scene, 0);
    }
  }
  /* The words change with the lights, and the button goes through the film for you, both ways. */
  const says = (t, what) => until(page, (t) => { const h = document.querySelector("h1"); return (h.getAttribute("aria-label") ?? h.textContent) === t; }, t, what);
  await go(page, "hero", 0);
  await says(OPENING, "the headline at the top");
  await page.click("#play");
  await says(AFTER, "the headline after closing");
  await page.waitForTimeout(moving ? 3600 : 500);
  assert.equal(await page.textContent("#play"), "Open it again");
  await page.focus("#play");
  await page.keyboard.press("Enter");
  await says(OPENING, "the headline after opening it again");
  await page.waitForTimeout(moving ? 1800 : 300);
}

/** The walk to the microphone goes with the scroll, both ways. With less motion it is one picture. */
async function aisle(page, moving) {
  const film = page.locator("[data-scene=hearing] .film");
  await go(page, "hearing", 0);
  if (!moving) return assert.equal(await film.locator("video").count(), 0, "hearing: a film with less motion");
  await page.waitForFunction(() => document.querySelector("[data-scene=hearing] video")?.readyState >= 2, null, { timeout: 30000 });
  const stands = (low, high, what) => until(page, ([low, high]) => { const v = document.querySelector("[data-scene=hearing] video"), t = v.currentTime / v.duration; return v.paused && !v.seeking && t >= low && t <= high; }, [low, high], `hearing: the walk ${what}`), by = (part) => page.evaluate((part) => scrollBy({ top: innerHeight * part, behavior: "instant" }), part);
  await stands(0.5, 0.8, "on the way");
  await by(0.4);
  await stands(0.85, 1, "near its end");
  await by(-1);
  await stands(0, 0.35, "back near its start");
}

/** The film that repeats: it runs while it is on screen, without any buttons. With less motion it is a picture. */
async function loops(page, moving) {
  for (const scene of ["care"]) {
    await go(page, scene, 0);
    const q = `[data-scene=${scene}]`, runs = (yes) => until(page, ([q, yes]) => { const v = document.querySelector(`${q} video`); return v && v.paused !== yes && (!yes || v.currentTime > 0); }, [q, yes], `${scene}: the film ${yes ? "running" : "standing still"}`);
    await until(page, (q) => { const i = document.querySelector(`${q} .film img`); return i.complete && i.naturalWidth > 0; }, q, `${scene}: the picture`);
    assert.equal(await page.locator(`${q} button`).count(), 0, `${scene}: a button on the film`);
    if (!moving) { assert.equal(await page.locator(`${q} video`).count(), 0, `${scene}: a film with less motion`); continue; }
    await page.waitForSelector(`${q} video`, { state: "attached" });
    await runs(true);
    await go(page, "limits");
    await runs(false);
    await go(page, scene, 0);
    await runs(true);
  }
}

/** Down the whole page and back up. Every part shows its own heading, whole, with its words inside the screen, and the header can be read over it. */
async function everyScene(page, live) {
  const size = page.viewportSize(), seen = new Set(), inside = (b) => b && b.x >= -1 && b.y >= 0 && b.x + b.width <= size.width + 1 && b.y + b.height <= size.height + 1;
  await go(page, "checks", 0);
  await until(page, () => document.querySelector("#checks-title").textContent.includes("12"), null, "the report's numbers");
  for (const scene of [...SCENES, ...SCENES.toReversed()]) {
    const pinned = ON_THE_MAP.includes(scene), reel = scene === "hero" || scene === "end";
    await go(page, scene, reel ? 0.02 : pinned ? 0.5 : 0);
    await page.waitForTimeout(live ? 450 : 120);
    assert.equal(await heading(page, scene), HEADS[scene]);
    const box = (q) => page.locator(`[data-scene=${scene}] ${q}`).first().boundingBox(), head = await box(":is(h1, h2)");
    if (pinned || reel || scene === "care" || scene === "hearing") assert.ok(inside(head), `${scene}: the heading is cut off, ${JSON.stringify(head)}`);
    if (pinned) { const b = await box(".words"); assert.ok(inside(b), `${scene}: the words are cut off, ${JSON.stringify(b)}`); }
    if (reel) {
      const under = await box(".under"), made = await box(".made");
      assert.ok(inside(under) && inside(made) && head.y + head.height <= under.y, `${scene}: the words do not fit, ${JSON.stringify([head, under, made])}`);
      const over = under.x < made.x + made.width && made.x < under.x + under.width && under.y + under.height > made.y + 2;
      assert.ok(!over, `${scene}: the label lies on the words, ${JSON.stringify([under, made])}`);
    }
    if (reel || pinned || LIGHT.includes(scene)) assert.equal(await page.evaluate(() => document.querySelector(".top").classList.contains("light")), LIGHT.includes(scene), `${scene}: the header has the wrong colours`);
    if (live && pinned) seen.add((await page.locator("canvas.world").screenshot()).toString("base64").slice(2000, 9000));
  }
  if (live) assert.ok(seen.size >= 2, "the map looks the same in both parts");
}

/** The four kinds of patients: the counts come from the city file. */
async function care(page) {
  const city = JSON.parse(readFileSync(new URL("../public/data/chicago/city.json", import.meta.url), "utf8")), col = (n) => city.tract_columns.indexOf(n), metro = city.hospitals.findIndex((h) => h.id === "metrosouth");
  const lost = city.tracts.filter((t) => t[col("h1")] === metro), sum = (n) => (Math.round(lost.reduce((s, t) => s + t[col(n)], 0) / 100) * 100).toLocaleString("en-US");
  await go(page, "care", 0);
  await page.waitForSelector(".patients li");
  assert.deepEqual(await page.$$eval(".patients b", (all) => all.map((b) => b.textContent)), [sum("heart"), sum("stroke"), "1,399", sum("no_ride")]);
  const said = await page.$$eval(".patients p", (all) => all.map((p) => p.textContent));
  for (const [i, words] of ["1.6 more deaths per 100", "297 stroke patients", "closed its own maternity ward", "28 to 40 minutes"].entries()) assert.ok(said[i].includes(words), `${words} is missing`);
  assert.ok(said[0].includes("within 90 days") && said[0].includes("9,193") && said[2].includes("37,443"));
  const both = drives.bus.filter((b) => b[0] !== null && b[1] !== null), mean = (k) => Math.round(both.reduce((s, b) => s + b[k], 0) / both.length);
  assert.deepEqual([mean(0), mean(1)], [28, 40]);
}

async function race(page, live) {
  await go(page, "home");
  const now = () => page.evaluate(() => window.show.facts.now.home), first = await now();
  assert.ok(first.after > first.before, "the drive after closing must be longer");
  /* The times stand there from the start. The bars end where the minutes say, and the trip without a car comes from the file. */
  const finished = async (h) => {
    await until(page, ([before, after]) => { const [a, b] = [...document.querySelectorAll(".lane i")].map((i) => i.getBoundingClientRect().right - i.parentElement.getBoundingClientRect().left), w = document.querySelector(".lane > div").offsetWidth; return Math.abs(a / w - before / after) < 0.01 && Math.abs(b / w - 1) < 0.01; }, [h.before, h.after], "the race finishing at both times");
    assert.deepEqual(await page.$$eval(".lane b", (all) => all.map((b) => Number(b.textContent))), [h.before, h.after].map(Math.round));
    const [, bus] = drives.bus[h.id], ride = await page.textContent(".ride");
    assert.ok(ride.includes(bus === null ? "more than a 13-minute walk" : `${bus} minutes`), ride);
  };
  await finished(first);
  await page.click("#another");
  const second = await now();
  assert.notEqual(second.id, first.id);
  assert.ok((await page.textContent(".race [role=status]")).includes(`${Math.round(second.before)} to ${Math.round(second.after)} minutes`));
  await finished(second);
  if (!live) return;
  await page.waitForTimeout(1500);
  /* A street on the map, found by asking the map where a home is. */
  const spot = await page.evaluate(() => { const { x, y } = window.show.world.project(300, 500); return [x, y]; });
  await page.mouse.click(...spot);
  await until(page, (id) => window.show.facts.now.home.id !== id, second.id, "a click on the map moving the home");
}

/** How many people still lose ten minutes or more, and how much time comes back. One health center is too far away to help with the ten minutes. */
async function clinics(page) {
  await go(page, "fix");
  if (await fact(page, "clinic") === null) assert.match(await page.textContent(".told"), /^9,193people lost 10 minutes or more\./);
  for (const [i, [share, still]] of [[93, "0"], [86, "0"], [33, "0"], [31, "0"], [12, "9,193"]].entries()) {
    await page.click(`.sites button:nth-child(${i + 1})`);
    assert.equal(await page.textContent(".told b"), still);
    const told = await page.textContent(".told span");
    assert.ok(told.includes(`${share}% of the lost time comes back.`) && told.includes(still === "0" ? "down from 9,193" : "still lose 10 minutes"), told);
  }
}

/** The page for the hearing lies beside the steps, whole and with the right numbers. */
async function paper(page) {
  await page.evaluate(() => document.querySelector(".hearing").scrollIntoView());
  await page.waitForSelector(".slot .paper", { timeout: 20000 });
  assert.ok((await page.textContent(".slot .paper-title")).includes("68,556"));
  assert.equal(await page.locator(".hearing .steps li").count(), 3);
  assert.ok((await page.textContent(".hearing address")).includes("Springfield, IL 62761"));
  await page.evaluate(() => document.querySelector(".slot").scrollIntoView({ block: "end" }));
  await page.waitForTimeout(900);
  const [sheet, slot, steps, wide] = await page.evaluate(() => [...[".slot .paper", ".slot", ".hearing .steps"].map((q) => { const b = document.querySelector(q).getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; }), innerWidth]);
  assert.ok(sheet[0] >= -1 && sheet[2] <= wide + 1 && Math.abs(sheet[2] - slot[2]) < 3, `the page is cut off: ${sheet.map(Math.round)} in ${slot.map(Math.round)}`);
  assert.ok(steps[2] <= slot[0] || steps[1] >= slot[3] - 1, `the page lies on the steps: ${sheet.map(Math.round)}, ${steps.map(Math.round)}`);
}

async function solids(page) {
  await go(page, "checks", 0.5);
  const rows = await page.$$eval(".eight li", (all) => all.map((li) => [...li.querySelectorAll("b")].map((n) => Number(n.textContent))));
  assert.equal(rows.length, 8);
  assert.deepEqual(rows[0], [12, 17]);
  for (const [report, real] of rows) assert.ok(real > report, `the report said ${report}, usual traffic says ${real}`);
  await page.click(".switch button:nth-child(2)");
  assert.equal(await page.getAttribute(".switch button:nth-child(2)", "aria-pressed"), "true");
  await page.waitForTimeout(900);
  const chart = page.locator(".checks canvas");
  await chart.evaluate((c) => c.scrollIntoView({ block: "center" }));
  assert.ok(await chart.evaluate((c) => { const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let red = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] < 140 && d[i + 3] > 120) red++; return red > 200; }), "the routes that were far off do not stand out");
  const b = await chart.boundingBox();
  await page.evaluate(([x, y]) => { const c = document.querySelector(".checks canvas"); c.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: x, clientY: y, pointerType: "mouse" })); }, [b.x + b.width * 0.32, b.y + b.height * 0.68]);
  await until(page, () => /^We estimated \d+ minutes\. Real trips took \d+\.$/.test(document.querySelector(".read").textContent), null, "a dot saying its two times");
  await page.click(".switch button:nth-child(1)");
  assert.equal(await page.locator(".eight li").count(), 8);
  await go(page, "limits", 0.5);
  const open = () => page.$$eval(".limits button", (all) => all.map((b) => b.getAttribute("aria-expanded")).join());
  await page.click(".limits li:nth-child(3) button, .limits div:nth-child(3) > h3 button");
  assert.equal((await open()).split(",").filter((v) => v === "true").length, 1, "one answer open at a time");
  assert.equal(await page.locator(".limits [id^=limit-]:not([inert])").count(), 1);
}

/** The header steps aside on the way down, comes back on the way up, and its links go to their parts. */
async function header(page, wide) {
  const away = () => page.evaluate(() => document.querySelector(".top").classList.contains("away"));
  await go(page, "care", 0); await page.waitForTimeout(200);
  await go(page, "again", 0); await page.waitForTimeout(200);
  assert.equal(await away(), true, "the header stays in the way");
  await page.evaluate(() => scrollBy({ top: -60, behavior: "instant" }));
  await until(page, () => !document.querySelector(".top").classList.contains("away"), null, "the header coming back");
  if (!wide) return;
  for (const [i, scene] of ["care", "home", "checks", "hearing"].entries()) {
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await until(page, () => window.show.facts.now.scene === "hero" && !document.querySelector(".top").classList.contains("away"), null, "the top of the page");
    await page.click(`.top .place:nth-of-type(${i + 1})`);
    await until(page, (s) => window.show.facts.now.scene === s, scene, `the link to ${scene}`);
    await page.waitForTimeout(1300);
    assert.equal(await fact(page, "scene"), scene, `the link to ${scene} overshoots`);
  }
}

async function pictures(page) {
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { scrollTo({ top: y, behavior: "instant" }); await new Promise((r) => setTimeout(r, 25)); } });
  /* The cities further along the row load when you get to them. */
  await page.evaluate(async () => { const row = document.querySelector(".cities ul"); row.scrollIntoView({ block: "center", behavior: "instant" }); for (let x = 0; x <= row.scrollWidth; x += 300) { row.scrollLeft = x; await new Promise((r) => setTimeout(r, 60)); } });
  await until(page, () => [...document.images].every((i) => i.complete && i.naturalWidth > 0), null, "every picture loading");
}

/** On a phone the map is higher than the window while the toolbar shows. What is drawn has to keep the map's own size, or a tap lands beside the home under it. */
async function toolbar(page) {
  const sizes = await page.evaluate(() => {
    const map = document.querySelector("canvas.world"), { world } = window.show, size = () => [world.width, world.height, map.clientWidth, map.clientHeight];
    map.style.height = `${innerHeight + 70}px`;
    window.show.resize();
    const low = size();
    map.style.height = "";
    window.show.resize();
    return [low, size(), innerHeight];
  });
  assert.equal(sizes[0][3], sizes[2] + 70);
  for (const [w, h, wide, high] of sizes.slice(0, 2)) assert.deepEqual([w, h], [wide, high], "the map is drawn in another size than it is shown");
}

async function landing(name, options, query, parts) {
  const page = await open(front + query, options), touch = !!options.hasTouch, moving = query.includes("full");
  await facts(page);
  /* The page can be read before the map is there. The rest of this needs the map. */
  await until(page, () => window.show.facts.now.ready, null, "the map being ready");
  await toolbar(page);
  if (parts !== "acts") await everyScene(page, moving);
  if (parts !== "scenes") { await films(page, moving); await loops(page, moving); await aisle(page, moving); await care(page); await race(page, !touch); await clinics(page); await paper(page); await solids(page); await header(page, options.viewport.width > 1100); await pictures(page); }
  done(name);
  return page;
}

/** From one page to the other and back, with the curtain and the motion setting. */
async function between() {
  const page = await open(`${front}?motion=full`, desktop);
  const lifted = () => until(page, () => getComputedStyle(document.querySelector(".curtain")).visibility === "hidden", null, "the curtain opening");
  await page.click(".hearing .actions a");
  await page.waitForFunction(() => document.querySelector("#sheet")?.open, null, { timeout: 45000 });
  assert.ok((await page.innerText("#paper h1")).includes("68,556"));
  await page.fill("#paper textarea", "Our bus does not go to Roseland.");
  assert.ok(page.url().includes("motion=full"), "the motion setting was lost between pages");
  await lifted();
  await page.keyboard.press("Escape");
  await page.click("a.name");
  await page.waitForFunction(() => window.show && window.ready, null, { timeout: 45000 });
  assert.ok(page.url().includes("motion=full"), "the motion setting was lost on the way back");
  await lifted();
  await page.goBack();
  await page.waitForFunction(() => window.atlas && window.ready, null, { timeout: 45000 });
  await lifted();
  await page.goForward();
  await page.waitForFunction(() => window.show && window.ready, null, { timeout: 45000 });
  await lifted();
  /* Dragging the row of cities must not open one. A click must. */
  await page.evaluate(() => document.querySelector(".cities li").scrollIntoView({ block: "center" }));
  await page.waitForTimeout(700);
  const b = await page.locator(".cities li:nth-child(2) a").boundingBox(), x = b.x + b.width / 2, y = Math.min(b.y + b.height / 2, 700);
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - 160, y, { steps: 8 }); await page.mouse.up();
  await page.waitForTimeout(900);
  assert.ok(!page.url().includes("try.html"), "dragging opened a city");
  await page.focus(".cities li:nth-child(3) a");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.atlas?.key === "houston" && document.querySelector("#hospitals option"), null, { timeout: 45000 });
  /* The curtain does not wait for a slow map. The page behind it says how far the map is. */
  let send;
  const wait = new Promise((go) => { send = go; });
  await page.goBack();
  await page.waitForFunction(() => window.show && window.ready, null, { timeout: 45000 });
  await lifted();
  await page.route("**/data/fresno/roads.bin.gz", async (r) => { await wait; await r.continue(); });
  await page.evaluate(() => [...document.querySelectorAll(".cities li a")].find((a) => a.href.endsWith("#fresno")).click());
  await page.waitForURL("**/try.html**", { timeout: 45000 });
  await lifted();
  await until(page, () => /^Loading the map, \d+%$/.test(document.querySelector("#tool-status")?.textContent ?? ""), null, "the progress of a slow map");
  assert.deepEqual(await page.evaluate(() => [window.atlas.ready, getComputedStyle(document.documentElement).backgroundColor]), [false, "rgb(11, 20, 28)"], "white words on a white page while the map loads");
  send();
  await page.waitForFunction(() => window.ready && window.atlas.key === "fresno" && document.querySelector("#close"), null, { timeout: 45000 });
  done("to the hearing page, back, forward, into Houston, and into Fresno on a slow connection");
}

/** From the front page straight to the map with MetroSouth closed, and from its finished page to the same place. */
async function myStreet() {
  const page = await open(`${front}?motion=full`, desktop);
  await page.click(".hearing .actions a.plain");
  const there = () => page.waitForFunction(() => window.ready && window.atlas?.key === "chicago" && document.querySelector("h1")?.getAttribute("aria-label")?.startsWith("68,556 people lost") && document.querySelector("#street"), null, { timeout: 45000 });
  await there();
  await street(page, "chicago", false);
  await page.setViewportSize(desktop.viewport);
  await page.keyboard.press("Escape");
  await until(page, () => !document.querySelector("#sheet"), null, "closing the page with the street");
  /* The panel is at its longest after a click beside the county, and the page can't scroll. */
  await page.evaluate(() => window.atlas.onMiss(true));
  for (const [width, height] of [[1707, 792], [1920, 861], [1920, 912], [1920, 1000], [1920, 1081], [1280, 741], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    /* The headline breaks its lines again 200 ms after the window changes. */
    await page.waitForTimeout(700);
    const room = await page.evaluate(() => { const el = document.querySelector(".ask"), b = el.getBoundingClientRect(); return [b.top - document.querySelector(".top").getBoundingClientRect().bottom, innerHeight - b.bottom, el.clientHeight - el.scrollHeight].map(Math.round); });
    assert.ok(room[0] >= -1 && room[1] >= 0 && room[2] >= 0, `the panel does not fit in ${width} x ${height}: ${room}`);
  }
  /* A low laptop window or a phone on its side has no room for every word, so the panel scrolls to each of them. */
  for (const [width, height] of [[1600, 741], [821, 861], [1280, 585], [844, 390]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(700);
    for (const q of ["#tool-page", ".ask .small a"]) assert.ok(await page.evaluate((q) => { const el = document.querySelector(q); el.scrollIntoView({ block: "center" }); return [...el.getClientRects()].every((b) => b.top >= 0 && b.bottom <= innerHeight && el.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2))); }, q), `${q} is out of reach in ${width} x ${height}`);
  }
  await page.evaluate(() => window.atlas.onMiss(false));
  for (const [width, height] of [[821, 1180], [834, 1194], [844, 390], [950, 800], [951, 800], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(250);
    assert.ok(await page.evaluate(() => [...document.querySelectorAll(".top > *")].every((el) => { const b = el.getBoundingClientRect(); return b.left >= -1 && b.right <= innerWidth + 1; })), `the header does not fit in ${width} x ${height}`);
  }
  await page.setViewportSize(desktop.viewport);
  await page.waitForTimeout(700);
  /* The keyboard's cross stays where Enter picks when the window gets narrow, and when it gets wide again. */
  for (const [width, height] of [[720, 900], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(500);
    await page.keyboard.press("Tab");
    await page.focus("#drag");
    await onCross(page);
    await page.waitForTimeout(150);
    const miss = await page.evaluate(() => { const el = document.querySelector(".tag.own"), b = el.getBoundingClientRect(), { world, mine } = window.atlas, at = world.project(mine.x, mine.y); return el.classList.contains("off") ? 0 : Math.hypot(b.left + parseFloat(el.style.getPropertyValue("--stem")) - at.x, b.bottom - at.y); });
    assert.ok(miss < 2, `the mark is ${miss} pixels off its street in a window ${width} wide`);
  }
  /* Away and straight back, before the other city has loaded: the answer goes with its city and never counts nobody. */
  await page.evaluate(() => { window.answers = new Set(); new MutationObserver(() => window.answers.add(document.querySelector("#result")?.textContent ?? "")).observe(document.querySelector("#ask"), { subtree: true, childList: true, characterData: true }); location.hash = "houston"; });
  await until(page, () => window.atlas.key === "houston", null, "leaving for Houston");
  await page.evaluate(() => { location.hash = "chicago"; });
  const ready = (key) => page.waitForFunction((key) => window.atlas?.key === key && window.atlas.ready && document.querySelector("#close, #reopen"), key, { timeout: 45000 });
  await ready("chicago");
  assert.deepEqual((await page.evaluate(() => [...window.answers])).filter((a) => a.includes("about 0 minutes")), [], "the page counted 0 people");
  assert.equal(await page.locator("#result").count(), 0, "a closure from before the change of city came back");
  /* A city picked while MetroSouth's is still loading stays picked. */
  await page.goto("about:blank");
  await page.goto(`${tools}?motion=full#metrosouth`);
  await page.waitForFunction(() => window.atlas?.key === "chicago" && !window.atlas.ready, null, { timeout: 45000, polling: "raf" });
  await page.evaluate(() => { location.hash = "houston"; });
  await ready("houston");
  await page.waitForTimeout(800);
  assert.deepEqual(await page.evaluate(() => [window.atlas.key, window.atlas.closed.length]), ["houston", 0], "MetroSouth took the page back");
  /* The button on the finished page works while the map behind it is still being built. */
  await page.goto("about:blank");
  await page.goto(`${tools}?motion=full#page`);
  await page.waitForFunction(() => { const pick = document.querySelector("#pick"); if (!pick || !window.atlas.city || window.atlas.ready) return false; pick.click(); return true; }, null, { timeout: 45000, polling: "raf" });
  await there();
  /* The headline changes too when MetroSouth takes the place of another closed hospital. */
  await page.selectOption("#hospitals", { label: "Roseland Community Hospital" });
  await page.click("#close");
  await until(page, () => document.querySelector("#result") && !document.querySelector("h1").getAttribute("aria-label")?.startsWith("68,556"), null, "closing Roseland");
  await page.evaluate(() => { location.hash = "metrosouth"; });
  await there();
  /* The finished page is opened from another city, so the map has to change first. */
  await page.goto(`${tools}?motion=full#houston`);
  await page.reload();
  await page.waitForFunction(() => window.ready && window.atlas.key === "houston", null, { timeout: 45000 });
  /* A finished page that arrives after another city was picked stays away. */
  await page.evaluate(() => { location.hash = "page"; });
  await page.evaluate(() => { location.hash = "houston"; });
  await page.waitForTimeout(1500);
  assert.equal(await page.locator("#sheet").count(), 0, "MetroSouth's page opened over Houston");
  /* The first link on the page does not take MetroSouth away while its map is still loading. */
  await page.goto("about:blank");
  await page.goto(`${tools}?motion=full#metrosouth`);
  await page.waitForFunction(() => window.atlas && !window.atlas.ready, null, { timeout: 45000, polling: "raf" });
  await page.evaluate(() => { location.hash = "ask"; });
  await there();
  await page.goto("about:blank");
  await page.goto(`${tools}?motion=full#houston`);
  await page.waitForFunction(() => window.ready && window.atlas.key === "houston", null, { timeout: 45000 });
  await page.evaluate(() => { location.hash = "page"; });
  await page.click("#pick");
  await there();
  done("picking a street on MetroSouth's map");
}

/** The page for the hospital that closed in 2026: its own numbers and questions, on one sheet, and the steps beside it. */
async function west() {
  const page = await open(`${front}?motion=full`, desktop);
  await go(page, "again");
  await page.click(".again .actions a");
  await page.waitForFunction(() => document.querySelector("#sheet")?.open && window.atlas, null, { timeout: 45000 });
  const text = await page.innerText("#paper");
  for (const f of ["When West Suburban Medical Center closed, 75,430", "Loretto Hospital", "51,464", "late March 2027", "on empty roads"]) assert.ok(text.includes(f), `${f} is not on West Suburban's page`);
  assert.ok((await page.textContent("#sheet aside")).includes("Springfield, IL 62761"));
  await page.waitForFunction("window.ready", null, { timeout: 45000 });
  /* There is no map of its streets, so the page does not promise one. */
  assert.equal(await page.locator("#pick").count(), 0);
  await onePage(page, "west suburban", 1);
  /* From the tool's own list, without leaving it. */
  await page.keyboard.press("Escape");
  await page.evaluate(() => { location.hash = "page"; });
  await until(page, () => document.querySelector("#sheet")?.open && document.querySelector("#paper h1").textContent.includes("MetroSouth"), null, "changing to MetroSouth's page");
  await onePage(page, "metrosouth", 1);
  await page.setViewportSize(desktop.viewport);
  await page.evaluate(() => { location.hash = "chicago"; });
  await until(page, () => !document.querySelector("#sheet"), null, "leaving the page for the map");
  for (const time of ["first", "second"]) {
    await page.click(".ask .small a[href='#west']");
    await until(page, () => document.querySelector("#sheet")?.open && document.querySelector("#paper h1").textContent.includes("West Suburban"), null, `opening West Suburban's page a ${time} time`);
    await page.keyboard.press("Escape");
    await until(page, () => !document.querySelector("#sheet"), null, "closing West Suburban's page");
  }
  /* The back button leaves a page, and a city. */
  await page.evaluate(() => { location.hash = "chicago"; });
  await page.click(".ask .small a[href='#west']");
  await until(page, () => document.querySelector("#sheet")?.open, null, "West Suburban's page before going back");
  await page.goBack();
  await until(page, () => !document.querySelector("#sheet"), null, "going back from West Suburban's page");
  await page.goto("about:blank");
  await page.goto(`${tools}?motion=full`);
  await page.waitForFunction(() => window.ready && window.atlas.key === "chicago", null, { timeout: 45000 });
  await page.evaluate(() => { location.hash = "houston"; });
  await until(page, () => window.atlas.key === "houston", null, "picking Houston");
  await page.goBack();
  await until(page, () => window.atlas.key === "chicago", null, "going back to Chicago");
  done("the hearing pages for West Suburban and MetroSouth");
}

/** A visitor whose connection drops a file is told so, and does not look at a dark screen. */
async function broken() {
  const context = await browser.newContext(desktop), page = await context.newPage();
  await page.route("**/data/*/roads.bin.gz", (r) => r.abort());
  await page.goto(`${front}?motion=full`);
  await page.waitForFunction(() => window.show, null, { timeout: 45000 });
  await page.evaluate(() => document.querySelector(".cities li a").click());
  await page.waitForURL("**/try.html**", { timeout: 45000 });
  await until(page, () => document.querySelector("#tool-status")?.textContent.startsWith("The map did not load"), null, "the message about the map that did not load");
  await page.waitForTimeout(2500);
  assert.match(await page.textContent("#tool-status"), /^The map did not load/, "the files that still arrived took the message away");
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector(".curtain")).visibility), "hidden", "the curtain hides the message that the map did not load");
  done("the message when a file is missing");
}

/** One sheet is not enough: it must hold the whole hearing page, and nothing else. */
async function onePage(page, key, maps, marked = false) {
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  assert.equal((pdf.toString("latin1").match(/\/Type\s*\/Page\b(?!s)/g) ?? []).length, 1, `${key} hearing page must be one page`);
  await page.setViewportSize({ width: 816, height: 1056 });
  await page.emulateMedia({ media: "print" });
  const print = await page.evaluate(() => {
    const paper = document.querySelector("#paper"), box = paper.getBoundingClientRect(), last = paper.lastElementChild.getBoundingClientRect(), img = paper.querySelector("img");
    return { wide: box.width, picture: img ? img.getBoundingClientRect().height : 999, spare: box.bottom - last.bottom, site: document.querySelector("#root").offsetHeight, columns: getComputedStyle(paper.querySelector(".two")).gridTemplateColumns.split(" ").length };
  });
  assert.ok(Math.abs(print.wide - 816) < 2 && print.picture > 150 && print.spare >= 30 && print.site === 0 && print.columns === 2, `${key} prints wrong: ${JSON.stringify(print)}`);
  if (maps) assert.ok(pdf.length > 60000, `${key} printed page looks empty, ${pdf.length} bytes`);
  if (marked) {
    /* A phone-sized window paints the picture a moment after the page has turned to paper. */
    let on = { pixels: 0 };
    for (let i = 0; i < 20 && on.pixels <= 2000; i++) { if (i) await page.waitForTimeout(150); on = await label(page, `data:image/png;base64,${(await page.locator("#paper img").screenshot()).toString("base64")}`); }
    assert.ok(on.pixels > 2000, `${key}: the street is cut off the printed map, ${JSON.stringify(on)}`);
  }
  await page.emulateMedia({ media: null });
}

/** The streets file, read here on its own: the closest street to a point, and its minutes with some hospitals shut. */
function streetsOf(key) {
  const file = (name) => readFileSync(new URL(`../public/data/${key}/${name}`, import.meta.url)), meta = JSON.parse(file("city.json")), road = gunzipSync(file("roads.bin.gz"));
  const drive = (at, ids, shut) => { const open = [0, 1, 2].find((q) => !shut.includes(road[ids + q])); return [road.readUInt16LE(at + 2 * open) / 100, road[ids + open]]; };
  const time = (m) => Math.max(1, Math.round(meta.traffic ? meta.traffic.start + meta.traffic.slope * m : m));
  return { meta, at(x, y, gone, closed) {
    let best = [Infinity];
    for (let i = 0; i < road.length; i += 32) {
      if (road.readUInt16LE(i + 8) === 65535) continue; // no road leads from here to a hospital
      const [ax, ay, bx, by] = [0, 2, 4, 6].map((o) => road.readInt16LE(i + o) * meta.unit), long = (bx - ax) ** 2 + (by - ay) ** 2;
      const k = long ? Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long)) : 0, far = Math.hypot(ax + (bx - ax) * k - x, ay + (by - ay) * k - y);
      if (far < best[0]) best = [far, i, k];
    }
    const [far, i, k] = best, go = (shut) => { const a = drive(i + 8, i + 24, shut), b = drive(i + 16, i + 27, shut); return [time(a[0] * (1 - k) + b[0] * k), (k < 0.5 ? a : b)[1]]; };
    const [before] = go(gone), [after, next] = go([...gone, ...closed]);
    return { far, before, after, next: meta.hospitals[next].name };
  } };
}

const says = ({ before, after, next }) => (after > before ? `Your street: ${before} minute${before === 1 ? "" : "s"} before, ${after} after, to ${next}.` : `Your street: about ${after} minute${after === 1 ? "" : "s"}, the same as before.`);

/** The dark label of a visitor's street on a picture of the map: how many of its pixels are there, and how far down. */
const label = (page, src) => page.evaluate(async (src) => {
  const img = new Image(); img.src = src; await img.decode();
  const c = document.createElement("canvas"), wide = c.width = img.naturalWidth, high = c.height = img.naturalHeight, pen = c.getContext("2d");
  pen.drawImage(img, 0, 0);
  const d = pen.getImageData(0, 0, wide, high).data, rows = new Array(high).fill(0), tall = Math.round((42 / 1424) * wide);
  for (let i = 0; i < d.length; i += 4) if (d[i] < 40 && d[i + 1] < 48 && d[i + 2] < 56) rows[Math.floor(i / 4 / wide)]++;
  let most = 0, at = 0;
  for (let r = 0; r + tall <= high; r++) { const n = rows.slice(r, r + tall).reduce((a, b) => a + b, 0); if (n > most) { most = n; at = (r + tall / 2) / high; } }
  return { pixels: Math.round(most * (1424 / wide) ** 2), at };
}, src);

/** The cross that the keyboard shows stands where Enter picks. */
async function onCross(page) {
  const cross = await page.evaluate(() => { const s = getComputedStyle(document.querySelector("#drag"), "::after"), { world } = window.atlas, at = world.project(world.eye.x, world.eye.y); return { shown: s.content !== "none", miss: Math.hypot(parseFloat(s.left) - at.x, parseFloat(s.top) - at.y) }; });
  assert.ok(cross.shown && cross.miss < 2, `the cross is not where Enter picks, ${JSON.stringify(cross)}`);
}

/** The arrow keys move the map, and Enter picks the street in the middle. */
async function byKeyboard(page, key) {
  await page.keyboard.press("Tab");
  await page.focus("#drag");
  const middle = () => page.evaluate(() => { const { x, y, distance } = window.atlas.world.eye; return { x, y, distance }; }), from = await middle();
  for (const k of ["ArrowRight", "ArrowUp", "+"]) await page.keyboard.press(k);
  await page.waitForTimeout(600);
  const now = await middle();
  assert.ok(Math.hypot(now.x - from.x, now.y - from.y) > 20 && now.distance < from.distance, "the keys do not move the map");
  await onCross(page);
  await page.keyboard.press("Enter");
  await until(page, () => document.querySelector("#unmark"), null, "Enter picking a street");
  const { mine, shut, gone, said } = await page.evaluate(() => ({ mine: window.atlas.mine, shut: window.atlas.closed, gone: window.atlas.gone(), said: document.querySelector("#street").textContent.replace("Remove it", "").trim() }));
  assert.ok(Math.hypot(mine.x - now.x, mine.y - now.y) < 160, "Enter picked a street far from the middle");
  assert.equal(said, says(streetsOf(key).at(mine.x, mine.y, gone, shut)));
  await page.click("#unmark");
  await until(page, () => !document.querySelector("#unmark"), null, "taking the keyboard's street off");
}

/** Waits until the camera stands still. */
const landed = (page) => page.waitForFunction(() => { const { x, y, distance, turn, tilt } = window.atlas.world.eye, now = [x, y, distance, turn, tilt].join(), same = now === window.eyeWas; window.eyeWas = now; return same; }, null, { timeout: 20000, polling: 400 });

/** At the map's edge a hospital is seen from another side, also when a touch stops the flight there. The note at the pointer and a hand on the map keep up with the camera. */
async function edge() {
  const page = await open(`${tools}?motion=full#nyc`, { viewport: { width: 1280, height: 720 } }), choose = (label) => page.selectOption("#hospitals", { label });
  const turn = () => page.evaluate(() => window.atlas.world.eye.turn), near = (a, b) => Math.abs(Math.sin(((a - b) * Math.PI) / 360)) < 0.002;
  const touches = { click: () => page.mouse.click(960, 420), key: async () => { await page.focus("#drag"); await page.keyboard.press("ArrowLeft"); } };
  for (const [name, touch] of Object.entries(touches)) {
    await choose("Bellevue Hospital Center");
    await landed(page);
    await choose("Staten Island University Hospital North");
    await page.waitForTimeout(600);
    await touch();
    assert.ok(!near(await turn(), 113), `the ${name} came too late to stop the camera`);
    await page.click("#close");
    await page.waitForTimeout(400);
    await landed(page);
    assert.ok(near(await turn(), 113), `after a ${name} in the middle of the flight the camera looks from ${await turn()}`);
  }
  /* The map moves and the pointer rests: the note is about the street that is under it now. */
  const notes = new Set();
  await page.mouse.move(1000, 420);
  for (const way of [0, -120, -120, -120, 120, 120]) {
    if (way) await page.mouse.wheel(0, way);
    await page.waitForTimeout(500);
    const [note, minutes] = await page.evaluate(() => { const { world, pointer } = window.atlas, c = document.querySelector(".cursor"), at = window.atlas.street(world.under(pointer.x, pointer.y)); return [c.classList.contains("on") ? c.textContent : "", at && [Math.round(at.after), Math.round(at.before)]]; });
    assert.equal(note, minutes ? `${minutes[0]} min to an emergency room${minutes[0] > minutes[1] ? `, was ${minutes[1]}` : ""}` : "", "the note at the pointer is about another street");
    notes.add(note);
  }
  assert.ok(notes.size > 1, "the same note everywhere proves nothing");
  /* After zooming out the map follows the hand, and does not jump first. */
  for (let i = 0; i < 3; i++) { await page.click(".zoom button:last-child"); await landed(page); }
  const place = () => page.evaluate(() => { const { world, city, chosen } = window.atlas, h = city.hospitals[chosen], p = world.project(h.x, h.y); return [p.x, p.y]; }), was = await place();
  await page.mouse.move(900, 560); await page.mouse.down(); await page.mouse.move(905, 560); await page.mouse.move(910, 560);
  await page.waitForTimeout(150);
  const now = await place();
  await page.mouse.up();
  assert.ok(Math.hypot(now[0] - was[0], now[1] - was[1]) < 16, `10 pixels of dragging moved the map from ${was.map(Math.round)} to ${now.map(Math.round)}`);
  /* A map that was turned by hand stays turned for the next hospital, and the next city starts on its own side. */
  await choose("Bellevue Hospital Center");
  await landed(page);
  await page.mouse.move(900, 400); await page.mouse.down({ button: "right" }); await page.mouse.move(740, 430, { steps: 6 }); await page.mouse.up({ button: "right" });
  const own = await turn();
  await choose("Woodhull Medical & Mental Health Center");
  await landed(page);
  assert.ok(!near(own, 38) && near(await turn(), own), `turned to ${own} by hand, and the next hospital is seen from ${await turn()}`);
  await page.evaluate(() => { location.hash = "fresno"; });
  await page.waitForFunction(() => window.atlas.key === "fresno" && window.atlas.ready, null, { timeout: 45000 });
  await landed(page);
  assert.ok(near(await turn(), -20), `Fresno is seen from ${await turn()}`);
  done("the camera at the edge of the map");
}

/** A visitor picks their own street. The map, the page and the words all give its minutes, and nothing about it leaves the browser. */
async function street(page, key, touch) {
  /* A place on the screen is only a place on the map once the camera stands still. */
  await landed(page);
  const file = streetsOf(key), { shut, gone, spots } = await page.evaluate(() => {
    const { world, closed } = window.atlas, spots = [];
    for (let x = 20; x < innerWidth; x += innerWidth / 24) for (let y = 20; y < innerHeight; y += innerHeight / 24) if (document.elementFromPoint(x, y)?.id === "drag") { const at = world.under(x, y); if (at) spots.push([x, y, at.x, at.y]); }
    return { shut: closed, gone: window.atlas.gone(), spots };
  });
  assert.ok(spots.length > 20, `${key}: only ${spots.length} places on the map can be touched`);
  const places = spots.map(([px, py, x, y]) => ({ px, py, x, y, ...file.at(x, y, gone, shut) })), all = places.filter((s) => s.far < 60).sort((a, b) => b.after - b.before - (a.after - a.before));
  assert.ok(all[0].after > all[0].before, `${key}: no street that lost time can be touched`);
  const sent = [], note = (r) => sent.push(`${r.method()} ${r.url()}`), pick = async ({ px, py }) => { if (touch) await page.touchscreen.tap(px, py); else await page.mouse.click(px, py); };
  const storage = () => page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie])), stored = await storage();
  page.on("request", note);
  /* Water, parks and the towns next door have no streets here. A click there says so and marks nothing. */
  const empty = places.find((s) => s.far > 200);
  if (empty) {
    await pick(empty);
    await until(page, () => document.querySelector("#street").textContent.startsWith("There are no drive times for that spot. Only streets in "), null, "an answer for a spot without streets");
    assert.equal(await page.locator("#unmark").count(), 0);
  }
  await pick(all[0]);
  const { before, after } = all[0], said = async () => (await page.textContent("#street")).replace("Remove it", "").trim(), lost = says(all[0]);
  await until(page, () => document.querySelector("#unmark"), null, "the street being marked");
  assert.equal(await said(), lost);
  /* Its dot stands on the street. Its words may have no room on a small screen, and the panel has them too. */
  await page.waitForTimeout(150);
  const tag = await page.evaluate(() => { const el = document.querySelector(".tag.own"), b = el.getBoundingClientRect(), { world, mine } = window.atlas, at = world.project(mine.x, mine.y); return { text: el.textContent, off: el.classList.contains("off"), bare: el.classList.contains("bare"), miss: Math.hypot(b.left + parseFloat(el.style.getPropertyValue("--stem")) - at.x, b.bottom - at.y) }; });
  assert.equal(tag.text, `My street${after} min to an emergency room, was ${before}`);
  assert.ok(!tag.off && tag.miss < 2, `${key}: the mark is not on its street, ${JSON.stringify(tag)}`);
  /* The note at the pointer keeps quiet on the marked street, where the tag already says it, and speaks again on the next one. */
  if (!touch) {
    const note = () => page.evaluate(() => { const c = document.querySelector(".cursor"); return c.classList.contains("on") ? c.textContent : ""; }), other = all.find((s) => Math.hypot(s.px - all[0].px, s.py - all[0].py) > 120);
    assert.equal(await note() === "", !tag.bare, "the note at the pointer repeats the tag, or both are silent");
    await page.mouse.move(other.px, other.py);
    await until(page, () => document.querySelector(".cursor.on"), null, "the note at the pointer on another street");
    assert.ok((await note()).includes("min"), "the note at the pointer has no minutes");
  }
  /* Another street takes its place, one that loses nothing if there is one on the screen. */
  const calm = all.find((s) => s.after === s.before);
  if (calm) { await pick(calm); await until(page, (old) => !document.querySelector("#street").textContent.includes(old), lost, "a second street"); assert.equal(await said(), says(calm)); }
  /* Close to the panel, the words of the mark move over for the panel's words. */
  const wordsEnd = await page.evaluate(() => { const { right, width } = document.querySelector("#ask").getBoundingClientRect(); return width < innerWidth * 0.7 ? right : Infinity; }), tight = all.find((s) => s.px > wordsEnd + 24 && s.px < wordsEnd + 110 && s.py > 160);
  if (tight) {
    await pick(tight); await until(page, (now) => document.querySelector("#street").textContent.startsWith(now), says(tight), "a street beside the panel"); await page.waitForTimeout(150);
    const sign = await page.evaluate(() => { const el = document.querySelector(".tag.own"); return { shown: !el.matches(".off, .bare"), gap: Math.round(el.getBoundingClientRect().left - document.querySelector("#ask").getBoundingClientRect().right) }; });
    assert.ok(sign.shown && sign.gap >= 0, `${key}: the mark beside the panel has no words, or they lie on the panel, ${JSON.stringify(sign)}`);
  }
  /* A click on the name of the closed hospital goes to the map under it, and does not open the hospital again. */
  const red = await page.evaluate(() => { const el = document.querySelector(".tag.shut:not(.off)"), b = el?.getBoundingClientRect(); return b && { px: b.left + b.width / 2, py: b.top + 12 }; });
  if (red) { await pick(red); await page.waitForTimeout(200); assert.equal(await page.locator("#result").count(), 1, `${key}: a click on the closed hospital's name opened it again`); }
  /* Nobody gets to an emergency room in 0 minutes, not even from its own door. */
  const door = await page.evaluate(() => { const { world, city, closed } = window.atlas, h = city.hospitals[closed[0]], p = world.project(h.x, h.y), at = world.under(p.x, p.y); return { px: p.x, py: p.y, x: at.x, y: at.y, on: document.elementFromPoint(p.x, p.y)?.id }; }), beside = file.at(door.x, door.y, gone, shut);
  if (door.on === "drag" && beside.far < 60) { await pick(door); await until(page, (now) => document.querySelector("#street").textContent.startsWith(now), says(beside), "the street beside the hospital"); }
  /* Dragging the map is not picking. */
  const kept = await said(), from = all[0];
  if (!touch) { await page.mouse.move(from.px, from.py); await page.mouse.down(); await page.mouse.move(from.px + 40, from.py + 10, { steps: 4 }); await page.mouse.move(from.px, from.py, { steps: 4 }); await page.mouse.up(); assert.equal(await said(), kept, "a drag picked a street"); }
  await pick(from);
  await until(page, (now) => document.querySelector("#street").textContent.startsWith(now), lost, "the first street again");
  /* The page is made with the street that lost time farthest from the hospital, which is the hardest one to keep on its map. */
  const h = file.meta.hospitals[shut[0]], away = (s) => Math.hypot(s.x - h.x, s.y - h.y), edge = all.filter((s) => s.after > s.before).sort((a, b) => away(b) - away(a))[0];
  await pick(edge);
  await until(page, (now) => document.querySelector("#street").textContent.startsWith(now), says(edge), "a street far from the hospital");
  await page.click("#tool-page");
  const mine = await page.textContent("#paper .mine"), would = file.meta.hospitals[shut[0]].id === "metrosouth" ? ["went", "is now"] : ["would go", "would be"];
  assert.equal(mine, `From my street, the drive to the closest emergency room ${would[0]} from ${edge.before} to ${edge.after} minutes. The closest one ${would[1]} ${edge.next}.`);
  assert.ok((await page.textContent("#sheet blockquote p")).endsWith(mine), "the words to say leave the street out");
  assert.equal(await page.locator("#pick").count(), 0);
  /* The label of the street is on the picture, at the height the sheet keeps in view, and still there when it is printed. */
  const drawn = await label(page, await page.getAttribute("#paper img", "src")), kept2 = parseFloat((await page.locator("#paper img").evaluate((i) => i.style.objectPosition)).split(" ")[1]) / 100;
  assert.ok(drawn.pixels > 3000 && Math.abs(drawn.at - kept2) < 0.03, `${key}: the street is not on the printed map, ${JSON.stringify([drawn, kept2])}`);
  await onePage(page, `${key} with a street`, 1, true);
  page.off("request", note);
  /* Only the photos of the ground may still be loading. An address with something added to it could carry the street away. */
  const photo = new RegExp(`^GET ${new URL(front).origin}/data/${key}/spots/[\\w-]+(\\.\\w+)+$`);
  assert.deepEqual(sent.filter((r) => !r.startsWith("GET data:") && !photo.test(r)), [], "something was sent while picking a street");
  assert.equal(await storage(), stored, "picking a street stored something");
  /* All of the visitor's own words are printed, also when they are longer than the box on the screen. */
  const onPaper = () => page.evaluate(() => { const el = document.querySelector("#paper .printed"), paper = document.querySelector("#paper"); return { high: el.offsetHeight, all: el.scrollHeight, letters: el.textContent.length, box: document.querySelector("#paper textarea").offsetHeight, spare: paper.getBoundingClientRect().bottom - paper.lastElementChild.getBoundingClientRect().bottom, map: paper.querySelector("img").getBoundingClientRect().height }; });
  for (const text of ["My mother has heart disease and nobody in our house can drive. ".repeat(6).trim(), "Our bus is slow.\n\n".repeat(27).trim()]) {
    await page.fill("#paper textarea.own", text);
    await page.emulateMedia({ media: "print" });
    const own = await onPaper();
    await page.emulateMedia({ media: null });
    assert.ok(own.high > 60 && own.all <= own.high && own.letters === text.length && own.box === 0 && own.spare >= 30 && own.map > 100, `${key}: the visitor's own words are cut off on paper, ${JSON.stringify(own)}`);
  }
  await page.fill("#paper textarea.own", "");
}

async function tool(key, options = { viewport: { width: 1280, height: 720 }, reducedMotion: "reduce" }, query = "", from = browser) {
  const page = await open(`${tools}${query}#${key}`, options, from), live = await page.evaluate(() => !!window.atlas.world);
  assert.equal(await page.evaluate(() => window.atlas.key), key);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "the tool scrolls sideways");
  const drawn = async () => (await page.locator("canvas.world").screenshot()).toString("base64"), before = live ? await drawn() : "";
  const words = () => page.evaluate(() => { const h = document.querySelector(".ask h1"), s = document.querySelector("#hospitals"); return { title: h.getAttribute("aria-label") ?? h.textContent, name: s.selectedOptions[0].textContent, all: s.options.length, map: window.atlas.hospitals.length }; });
  /* Everything someone needs has to be on the screen, clear of the header, with nothing over it. */
  const reach = (list) => page.evaluate((list) => {
    const box = document.querySelector(".ask").getBoundingClientRect(), top = document.querySelector(".top").getBoundingClientRect();
    return box.top >= top.bottom - 1 && box.bottom <= innerHeight && list.every((q) => { const el = document.querySelector(q), b = el.getBoundingClientRect(), hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return b.right <= innerWidth && el.contains(hit); });
  }, list);
  const start = await words(), told = await page.innerText(".ask");
  assert.equal(start.title, "What if your hospital closed?");
  assert.deepEqual([told.includes("turns red"), told.includes("only an example")], [live, !live], "the words do not fit the picture");
  assert.equal(start.all, start.map, "the picker misses a hospital");
  await page.waitForTimeout(300);
  assert.ok(await reach(["#hospitals", "#close"]), `${key}: the picker or the button is out of reach`);
  /* A street can be picked before anything closes, and its minutes are said too. */
  if (live) {
    await page.keyboard.press("Tab");
    await page.focus("#drag");
    await page.keyboard.press("Enter");
    await until(page, () => /^Your street: about \d+ minutes? to .+\. Remove it$/.test(document.querySelector("#street").textContent), null, "the minutes of a street before a closure");
    await page.click("#unmark");
    await until(page, () => !document.querySelector("#street").textContent, null, "taking that street off");
    await page.evaluate(() => window.atlas.onMiss(true));
    await until(page, () => document.querySelector("#street").textContent.startsWith("There are no drive times for that spot"), null, "the message about a spot without a street");
    await page.selectOption("#hospitals", { index: 1 });
    await until(page, () => !document.querySelector("#street").textContent, null, "the message leaving with its hospital");
    /* Notes where the closed hospital is on the picture for its page. */
    await page.evaluate(() => { const { world } = window.atlas, draw = world.draw.bind(world); world.draw = () => { draw(); if (world.width === 1424) { const h = window.atlas.city.hospitals[window.atlas.closed[0]], at = world.project(h.x, h.y); window.framed = at.x > 0 && at.x < 1424 && at.y > 0 && at.y < 510; } }; });
  }
  /* Every hospital can be closed, and the page answers for each one with its own numbers. */
  const seen = new Set();
  for (const value of await page.$$eval("#hospitals option", (list) => list.map((o) => o.value))) {
    await page.selectOption("#hospitals", value);
    await page.click("#close");
    await page.waitForSelector("#result");
    const { title } = await words();
    /* MetroSouth did close, and nothing else here has. */
    const past = (await words()).name === "MetroSouth Medical Center";
    assert.match(title, past ? /^68,556 people lost their closest emergency room$/ : /^[\d,]+ people lose their closest emergency room$/);
    assert.match(await page.textContent("#result"), past ? /average drive went from 9 to 14 minutes in usual traffic\. For 9,193 of them it grew by 10 minutes/ : new RegExp(`average drive (goes from [\\d.]+ to [\\d.]+|stays at about [\\d.]+) minutes ${key === "chicago" ? "in usual traffic" : "on empty roads"}\\.`));
    assert.ok(await reach(["#hospitals", "#tool-page", "#reopen"]), `${key}: the answer for hospital ${value} does not fit`);
    seen.add(title);
    if (live) {
      await page.click("#tool-page");
      await until(page, () => document.querySelector("#paper img"), null, "the page with its map");
      assert.ok(await page.evaluate(() => window.framed), `${key}: hospital ${value} is not on the map of its own page`);
      assert.deepEqual((await page.evaluate(() => `${document.querySelector("#paper").innerText} ${document.querySelector("#sheet blockquote").innerText}`)).match(/\b(?:about|roughly) 0\b|(?<![\d.])1 minutes|from ([\d.]+) to \1 minutes/gi), null, `${key}: the page of hospital ${value} counts nobody, or a change that is none`);
      /* Both tables count everyone in the title. A department at another address closes too, so nobody is sent there. */
      const sheet = await page.evaluate(() => {
        const { city, chosen } = window.atlas, [towns, next] = [...document.querySelectorAll("#paper tbody")], sum = (t) => [...t.rows].reduce((s, r) => s + Number(r.cells[1].textContent.replaceAll(",", "")), 0);
        return { title: document.querySelector("#paper h1").textContent, sums: [sum(towns), sum(next)], next: next.textContent, answer: document.querySelector("#result").textContent, part: city.hospitals.find((h) => h.of === city.hospitals[chosen].id)?.name };
      });
      const people = Number(title.split(" ")[0].replaceAll(",", ""));
      assert.ok(sheet.title.includes(title.split(" ")[0]));
      assert.deepEqual(sheet.sums, [people, people], `${key}: the tables of hospital ${value} do not add up`);
      if (sheet.part) assert.ok(sheet.title.includes(sheet.part) && sheet.answer.includes(`${sheet.part} is part of this hospital`) && !sheet.next.includes(sheet.part), `${sheet.part} stays open without its hospital`);
      await page.keyboard.press("Escape");
      await until(page, () => !document.querySelector("#sheet")?.open, null, "closing a hearing page");
    }
  }
  assert.equal(seen.size, start.all, "two hospitals gave the same answer");
  if (live && query) {
    /* The page slides in like paper from a printer. It has to be whole when somebody prints it in that second. */
    await page.click("#tool-page");
    await page.waitForSelector("#paper");
    await page.emulateMedia({ media: "print" });
    assert.deepEqual(await page.evaluate(() => { const p = document.querySelector("#paper"); return [p.getAnimations().length, Math.round(p.getBoundingClientRect().top)]; }), [0, 0], `${key}: the page is cut off when it is printed at once`);
    await page.emulateMedia({ media: null });
    await page.keyboard.press("Escape");
    await until(page, () => !document.querySelector("#sheet")?.open, null, "closing the page that was printed at once");
  }
  if (live) { await page.waitForTimeout(400); assert.notEqual(await drawn(), before, "closing a hospital changed nothing on the map"); }
  /* A hospital's name on the map does the same as the picker. */
  if (live && !options.isMobile) {
    /* From the hospital with the closest neighbor, because some cities have few. */
    const crowded = await page.evaluate(() => { const all = window.atlas.hospitals, gap = (h) => Math.min(...all.filter((o) => o !== h).map((o) => Math.hypot(o.x - h.x, o.y - h.y))); return String([...all].sort((a, b) => gap(a) - gap(b))[0].index); });
    await page.selectOption("#hospitals", crowded);
    const others = page.locator(".tag.pick:not(.off):not(.now)");
    await page.waitForTimeout(500);
    /* Up close there may be only one, so zoom out the way a visitor would. */
    for (let i = 0; i < 6 && !(await others.count()); i++) { await page.click(".zoom button:last-child"); await page.waitForTimeout(450); }
    assert.ok(await others.count(), `${key}: zooming out shows no other hospital`);
    const name = await others.first().locator(".tag-title").textContent();
    await others.first().click();
    assert.equal((await words()).name, name);
    await page.click("#close");
  }
  /* Without a street the page does not mention one, and with 3D it offers to add one. */
  await page.click("#tool-page");
  const { name } = await words();
  assert.equal(await page.locator("#paper .mine").count(), 0);
  assert.equal(await page.locator("#pick").count(), live ? 1 : 0);
  if (live) {
    await page.click("#pick");
    await until(page, () => !document.querySelector("#sheet"), null, "going back to the map to pick a street");
    await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() => document.activeElement.id), "drag", "the keyboard does not continue on the map");
    if (!options.hasTouch) await byKeyboard(page, key);
    await street(page, key, !!options.hasTouch);
    await page.setViewportSize(options.viewport);
    await page.keyboard.press("Escape");
    await until(page, () => !document.querySelector("#sheet")?.open, null, "closing the page with the street");
    await page.click("#unmark");
    await until(page, () => !document.querySelector("#unmark") && !document.querySelector(".tag.home:not(.off)"), null, "taking the street off");
    await page.click("#tool-page");
  }
  assert.ok((await page.innerText("#paper h1")).startsWith(`If ${name} closes, `));
  assert.equal(await page.locator("#paper img").count(), live ? 1 : 0);
  assert.match(await page.textContent("#sheet .steps"), key === "chicago" ? /Springfield, IL 62761/ : /Ask your state health department/);
  assert.match(await page.textContent("#sheet blockquote"), /^My name is .+If .+ closes, [\d,]+ people lose their closest emergency room\./);
  await onePage(page, key, live);
  await page.setViewportSize(options.viewport);
  await page.keyboard.press("Escape");
  await until(page, () => !document.querySelector("#sheet")?.open, null, "Escape closing the page to print");
  await page.click("#reopen");
  await until(page, () => !document.querySelector("#result") && document.querySelector("h1").textContent.includes("What if your hospital closed?"), null, "reopening all");
  if (key === "chicago" && live) {
    /* The picture for the page must leave the map as it was, and the map must move under the pointer. */
    const still = await drawn();
    await page.mouse.move(900, 400); await page.mouse.down(); await page.mouse.move(760, 330, { steps: 5 }); await page.mouse.up();
    await page.waitForTimeout(300);
    assert.notEqual(await drawn(), still, "dragging did not move the map");
    const far = await page.evaluate(() => window.atlas.world.eye.distance);
    await page.click(".zoom button:first-child");
    await page.waitForTimeout(500);
    assert.ok(await page.evaluate(() => window.atlas.world.eye.distance) < far, "zooming in did not zoom in");
  }
  done(`tool ${key}${options.isMobile ? " on a phone" : ""}${live ? "" : " without 3D"}`);
}

const desktop = { viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" };
const phone = (width, height) => ({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

/** A browser with no 3D support still gets every word, every control and a picture of every scene. */
async function without3D() {
  const flat = await chromium.launch({ channel: "msedge", headless: true, args: ["--disable-gpu", "--disable-3d-apis"] });
  const page = await open(`${front}?motion=full`, desktop, flat);
  await until(page, () => window.show.facts.now.ready, null, "the numbers being ready");
  assert.equal(await fact(page, "flat"), true);
  await facts(page);
  assert.equal(await page.locator(".hearing .actions a.plain").count(), 0, "a street can't be picked without 3D");
  for (const scene of ON_THE_MAP) {
    await go(page, scene);
    await until(page, () => { const i = document.querySelector("img.still"); return i.complete && i.naturalWidth > 0; }, null, `the picture of ${scene}`);
  }
  await films(page, true); await care(page); await race(page, false); await clinics(page); await paper(page); await solids(page);
  done("the front page without 3D");
  await tool("chicago", desktop, "", flat);
  await flat.close();
}

/** Scrolls the whole page with the mouse wheel and looks at every frame for the things that make scrolling feel broken. */
async function scrolling(down) {
  const page = await open(`${front}?motion=full`, { ...desktop });
  await page.waitForFunction(() => window.show.facts.now.ready && document.querySelector(".hero video")?.readyState >= 2, null, { timeout: 40000 });
  if (!down) { await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" })); await page.waitForTimeout(1500); }
  await page.mouse.move(720, 450);
  await page.evaluate((down) => {
    const seen = window.seen = { wrongWay: 0, twoParts: [], restarts: {}, behind: 0, film: 0, labels: 0, frames: 0 }, sticks = [...document.querySelectorAll(".scene .stick")], hero = document.querySelector(".hero"), video = hero.querySelector("video");
    let y = scrollY, moving = "";
    const look = () => {
      const step = scrollY - y, scene = window.show.facts.now.scene;
      if (down ? step < -1 : step > 1) seen.wrongWay++;
      /* The film may trail the page by a moment, but it has to keep up. */
      const done = (scrollY / (hero.offsetHeight - innerHeight) - 0.04) / 0.68;
      if (done > 0.02 && done < 0.98) { seen.film++; if (Math.abs(video.currentTime / video.duration - done) > 0.12) seen.behind++; }
      if (Math.abs(step) > 1 && document.querySelector(".cursor.on")) seen.labels++;
      const shown = sticks.filter((s) => { const b = s.getBoundingClientRect(); return +getComputedStyle(s).opacity > 0.1 && b.top < innerHeight - 1 && b.bottom > 1; });
      if (shown.length > 1 && scene === "home") seen.twoParts.push(scene);
      /* A headline that starts over while its part is in full view. */
      const top = shown.length === 1 && +getComputedStyle(shown[0]).opacity > 0.99 && ["home", "fix"].includes(scene) ? shown[0].querySelector("h1, h2") : null, line = top?.querySelector(".line");
      const name = line && new DOMMatrix(getComputedStyle(line).transform).m42 > 8 ? top.textContent : "";
      if (name && name !== moving) seen.restarts[name] = (seen.restarts[name] ?? 0) + 1;
      moving = name; y = scrollY; seen.frames++;
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  }, down);
  const end = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  for (let i = 0; i < 400; i++) { await page.mouse.wheel(0, down ? 120 : -120); await page.waitForTimeout(i % 7 ? 60 : 200); const y = await page.evaluate(() => scrollY); if (down ? y > end - 3 : y < 1) break; }
  const seen = await page.evaluate(() => window.seen), way = down ? "down" : "up";
  assert.ok(seen.frames > 300 && seen.film > 20, `too few frames to judge scrolling ${way}: ${seen.frames}, ${seen.film}`);
  const faults = [];
  if (seen.wrongWay) faults.push(`the page moved against the wheel in ${seen.wrongWay} frames`);
  if (seen.twoParts.length) faults.push(`words of two parts showed at once in ${seen.twoParts.length} frames (${[...new Set(seen.twoParts)]})`);
  if (seen.behind > seen.film * 0.05) faults.push(`the opening film was far behind in ${seen.behind} of ${seen.film} frames`);
  if (seen.labels) faults.push(`the pointer's label stayed on in ${seen.labels} moving frames`);
  for (const [name, times] of Object.entries(seen.restarts)) if (times > 1) faults.push(`"${name}" started over ${times} times`);
  assert.deepEqual(faults, [], `scrolling ${way}: ${faults.join("; ")}`);
  if (down) {
    /* The wheel glides on for a moment, and a jump during that would be undone. */
    await page.waitForTimeout(1500);
    /* The keyboard can reach every part, and what it reaches can be seen. */
    await go(page, "hero", 0);
    await page.focus(".hero a");
    for (let i = 0; i < 9; i++) {
      await page.keyboard.press("Tab");
      await until(page, () => { const s = document.activeElement.closest(".stick"); return !s || +getComputedStyle(s).opacity > 0.98; }, null, `the page following the Tab key, stop ${i + 1}`);
    }
  }
  done(`scrolling ${way} with the wheel`);
}

const groups = {
  front: [() => landing("desktop, every part down and up", { ...desktop }, "?motion=full", "scenes"), () => landing("desktop, everything you can do", { ...desktop }, "?motion=full", "acts")],
  still: [() => landing("desktop, less motion", { ...desktop, viewport: { width: 1366, height: 768 } }, ""), () => landing("a short, wide window", { ...desktop, viewport: { width: 1280, height: 640 } }, "?motion=full", "scenes")],
  phone: [() => landing("phone", phone(390, 844), "?motion=full"), () => landing("small phone, less motion", { ...phone(320, 640), reducedMotion: "reduce" }, "")],
  between: [between, west, myStreet, edge, broken],
  tool: [...["chicago", "sf", "houston", "fresno", "nyc"].map((key) => () => tool(key)), () => tool("sf", phone(390, 844), "?motion=full"), () => tool("fresno", phone(320, 640), "?motion=full")],
  flat: [without3D],
  scroll: [() => scrolling(true), () => scrolling(false)],
};
const only = process.argv.slice(3), chosen = Object.entries(groups).filter(([name]) => !only.length || only.includes(name)).flatMap(([, tests]) => tests);
/* AT_ONCE=2 keeps a busy graphics card from making the tests wait for each other. */
const line = [...chosen], work = async () => { for (let test; (test = line.shift());) await test().catch((e) => problems.push(e.message.slice(0, 600))); };
await Promise.all(Array.from({ length: Math.min(Number(process.env.AT_ONCE) || line.length, line.length) }, work));
await browser.close();
if (problems.length) { console.log("PROBLEMS", [...new Set(problems)]); process.exit(1); }
console.log("all good");
