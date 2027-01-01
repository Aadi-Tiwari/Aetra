/* Goes through the built site like a visitor and stops on anything broken.
   Usage: PW=<path to playwright-core> node scripts/walk.mjs http://localhost:5191/ [front] [still] [phone] [between] [tool] [flat] [scroll] */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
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

/** The film that repeats: it runs while it is on screen, and the button stops it. With less motion it waits for the button. */
async function loops(page, moving) {
  for (const scene of ["care"]) {
    await go(page, scene, 0);
    const q = `[data-scene=${scene}]`, runs = (yes) => until(page, ([q, yes]) => { const v = document.querySelector(`${q} video`); return v && v.paused !== yes && (!yes || v.currentTime > 0); }, [q, yes], `${scene}: the film ${yes ? "running" : "standing still"}`);
    await page.waitForSelector(`${q} video`, { state: "attached" });
    if (!moving) { await runs(false); await page.click(`${q} .pause`); }
    await runs(true);
    assert.equal(await page.textContent(`${q} .pause`), "Pause film");
    await page.click(`${q} .pause`);
    await runs(false);
    assert.equal(await page.textContent(`${q} .pause`), "Play film");
    if (!moving) continue;
    await page.click(`${q} .pause`);
    await runs(true);
    await go(page, "limits");
    await runs(false);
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
    assert.ok(ride.includes(bus === null ? "no weekday bus" : `${bus} minutes`), ride);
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

async function landing(name, options, query, parts) {
  const page = await open(front + query, options), touch = !!options.hasTouch, moving = query.includes("full");
  await facts(page);
  /* The page can be read before the map is there. The rest of this needs the map. */
  await until(page, () => window.show.facts.now.ready, null, "the map being ready");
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
  done("to the hearing page, back, forward, and into Houston");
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
  await onePage(page, "west suburban", 1);
  /* From the tool's own list, without leaving it. */
  await page.keyboard.press("Escape");
  await page.evaluate(() => { location.hash = "page"; });
  await until(page, () => document.querySelector("#sheet")?.open && document.querySelector("#paper h1").textContent.includes("MetroSouth"), null, "changing to MetroSouth's page");
  await onePage(page, "metrosouth", 1);
  done("the hearing pages for West Suburban and MetroSouth");
}

/** One sheet is not enough: it must hold the whole hearing page, and nothing else. */
async function onePage(page, key, maps) {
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
  await page.emulateMedia({ media: null });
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
    return box.top >= top.bottom - 1 && box.bottom <= innerHeight && list.every((q) => { const el = document.querySelector(q), b = el.getBoundingClientRect(), hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return el.contains(hit); });
  }, list);
  const start = await words();
  assert.equal(start.title, "What if your hospital closed?");
  assert.equal(start.all, start.map, "the picker misses a hospital");
  await page.waitForTimeout(300);
  assert.ok(await reach(["#hospitals", "#close"]), `${key}: the picker or the button is out of reach`);
  /* Every hospital can be closed, and the page answers for each one with its own numbers. */
  const seen = new Set();
  for (const value of await page.$$eval("#hospitals option", (list) => list.map((o) => o.value))) {
    await page.selectOption("#hospitals", value);
    await page.click("#close");
    await page.waitForSelector("#result");
    const { title } = await words();
    assert.match(title, /^[\d,]+ people lose their closest emergency room$/);
    assert.match(await page.textContent("#result"), /average drive (goes from \d+ to \d+|stays at about \d+) minutes\./);
    assert.ok(await reach(["#hospitals", "#tool-page", "#reopen"]), `${key}: the answer for hospital ${value} does not fit`);
    seen.add(title);
  }
  assert.equal(seen.size, start.all, "two hospitals gave the same answer");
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
    const name = await others.first().textContent();
    await others.first().click();
    assert.equal((await words()).name, name);
    await page.click("#close");
  }
  await page.click("#tool-page");
  const { name } = await words();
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
  between: [between, west],
  tool: [...["chicago", "sf", "houston", "fresno", "nyc"].map((key) => () => tool(key)), () => tool("sf", phone(390, 844), "?motion=full")],
  flat: [without3D],
  scroll: [() => scrolling(true), () => scrolling(false)],
};
const only = process.argv.slice(3), chosen = Object.entries(groups).filter(([name]) => !only.length || only.includes(name)).flatMap(([, tests]) => tests);
for (const r of await Promise.allSettled(chosen.map((test) => test()))) if (r.status === "rejected") problems.push(r.reason.message.slice(0, 600));
await browser.close();
if (problems.length) { console.log("PROBLEMS", [...new Set(problems)]); process.exit(1); }
console.log("all good");
