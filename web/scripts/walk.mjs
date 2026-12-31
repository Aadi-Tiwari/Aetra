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
const count = (t) => Number(t.replace(/\D/g, ""));
const slide = (page, q, v) => page.$eval(q, (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, v); el.dispatchEvent(new Event("input", { bubbles: true })); }, String(v));

/** Scrolls to a point inside a part of the page and waits until the page agrees it is there. */
async function go(page, scene, at = 0.5) {
  await page.evaluate(([s, a]) => scrollTo({ top: window.show.place(s, a), behavior: "instant" }), [scene, at]);
  await until(page, (s) => window.show.facts.now.scene === s, scene, `arriving at ${scene}`);
}

/** The drives file, counted here on its own, so the page is not checked against itself. */
const drives = JSON.parse(readFileSync(new URL("../public/data/drives.json", import.meta.url), "utf8"));

const SCENES = ["hero", "care", "home", "clock", "next", "guess", "fix", "hearing", "checks", "again", "act", "cities", "limits", "end"];
const HEADS = { hero: "68,556 people lost their closest emergency room", care: "Why minutes matter", home: "One home, two trips to the ER", clock: "Everyone leaves at once", next: "Three hospitals took 92% of them", guess: "The state's report said 12 minutes", fix: "Bring emergency care back", hearing: "Bring one page to the hearing", checks: "Checked against 26,194 real trips", again: "It happened again in March 2026", act: "What you can do about it", cities: "Five cities to try", limits: "What it can't tell you", end: "Is a hospital near you closing?" };
const ON_THE_CITY = ["care", "home", "clock", "next", "guess", "fix", "end"];

async function facts(page) {
  assert.equal((await page.textContent("h1")).trim(), "See who loses emergency care when a hospital closes");
  const text = await page.evaluate(() => document.querySelector("main").textContent);
  for (const f of ["1.9 minutes", "80% of routes", "three minutes", "92%"]) assert.ok(text.includes(f), `${f} missing`);
  assert.match(await page.textContent("footer"), /© OpenStreetMap contributors.*© Cook County/, "the credits the licenses ask for");
  assert.equal(await page.locator("video").count(), 0, "no films");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "the page scrolls sideways");
  for (const link of await page.$$eval("a[href*='#']", (all) => all.filter((a) => a.host === location.host && a.pathname === location.pathname).map((a) => a.hash))) assert.ok(await page.$(link), `${link} goes nowhere`);
}

/** Holding closes the hospital. Letting go early does not. */
async function hold(page, touch) {
  const b = await page.locator("#hold").boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  const cdp = touch ? await page.context().newCDPSession(page) : null;
  const down = () => cdp ? cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] }) : page.mouse.move(x, y).then(() => page.mouse.down());
  const up = () => cdp ? cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }) : page.mouse.up();
  await down(); await page.waitForTimeout(400); await up();
  await page.waitForTimeout(700);
  assert.equal(await fact(page, "closed"), false, "a short press closed the hospital");
  await down();
  await until(page, () => window.show.facts.now.closed, null, "holding closes the hospital");
  await up();
  await until(page, () => document.querySelector("h1").textContent.includes("68,556"), null, "the headline after closing");
  await page.click("#reopen");
  await until(page, () => !window.show.facts.now.closed && document.querySelector("#hold"), null, "opening it again");
  /* A screen reader clicks without pressing anything. A keyboard holds the key down. */
  await page.$eval("#hold", (b) => b.click());
  await until(page, () => window.show.facts.now.closed, null, "closing with a screen reader");
  await page.click("#reopen");
  await until(page, () => !window.show.facts.now.closed && document.querySelector("#hold"), null, "opening it a second time");
  await page.waitForTimeout(300);
  await page.focus("#hold");
  await page.keyboard.down("Enter");
  await until(page, () => window.show.facts.now.closed, null, "closing with the keyboard");
  await page.keyboard.up("Enter");
}

/** Down the whole page and back up. Every part shows its own heading, whole, and the header can be read over it. */
async function everyScene(page, live) {
  const size = page.viewportSize(), seen = new Set();
  for (const scene of [...SCENES, ...SCENES.toReversed()]) {
    await go(page, scene, scene === "hero" ? 0.2 : 0.5);
    await page.waitForTimeout(live ? 450 : 120);
    const head = page.locator(`[data-scene=${scene}] :is(h1, h2)`).first();
    assert.equal((await head.getAttribute("aria-label")) ?? (await head.textContent()).trim(), HEADS[scene]);
    if (ON_THE_CITY.includes(scene)) {
      for (const [what, box] of [["heading", await head.boundingBox()], ["words", await page.locator(`[data-scene=${scene}] ${scene === "next" ? ".piles" : ".words"}`).boundingBox()]])
        assert.ok(box && box.x >= -1 && box.y >= 0 && box.x + box.width <= size.width + 1 && box.y + box.height <= size.height + 1, `${scene}: the ${what} is cut off, ${JSON.stringify(box)}`);
    }
    const dark = scene === "checks" || ["hero", "care", "home", "clock", "next", "guess", "fix"].includes(scene);
    if (live) await until(page, (d) => window.show.facts.now.dark === d, dark, `${scene} being ${dark ? "dark" : "light"}`);
    if (live && ON_THE_CITY.includes(scene)) seen.add((await page.locator("canvas.world").screenshot()).toString("base64").slice(2000, 9000));
  }
  if (live) assert.ok(seen.size >= 6, `the city looks the same in different parts, ${seen.size} views`);
}

/** The four kinds of patients: the counts come from the city file, and scrolling opens one after the other. */
async function care(page) {
  const city = JSON.parse(readFileSync(new URL("../public/data/chicago/city.json", import.meta.url), "utf8")), col = (n) => city.tract_columns.indexOf(n), metro = city.hospitals.findIndex((h) => h.id === "metrosouth");
  const lost = city.tracts.filter((t) => t[col("h1")] === metro), sum = (n) => (Math.round(lost.reduce((s, t) => s + t[col(n)], 0) / 100) * 100).toLocaleString("en-US");
  await go(page, "care", 0.1);
  assert.deepEqual(await page.$$eval(".patients b", (all) => all.map((b) => b.textContent)), [sum("heart"), sum("stroke"), "1,399", sum("no_ride")]);
  for (const [i, words] of ["1.6 more deaths per 100", "297 stroke patients", "closed its own maternity ward", "28 to 40 minutes"].entries()) {
    await go(page, "care", (i + 0.5) / 4);
    await until(page, (i) => window.show.facts.now.step === i, i, `patient ${i} opening`);
    assert.ok((await page.textContent(".patients .open div")).includes(words));
  }
  const both = drives.bus.filter((b) => b[0] !== null && b[1] !== null), mean = (k) => Math.round(both.reduce((s, b) => s + b[k], 0) / both.length);
  assert.deepEqual([mean(0), mean(1)], [28, 40]);
  await page.click(".patients li:nth-child(1) button");
  await until(page, () => window.show.facts.now.step === 0, null, "a click opening the first patient");
  /* The click glides there, and a jump during that would be undone. */
  await page.waitForTimeout(1200);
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

async function clock(page) {
  await go(page, "clock");
  assert.equal(count((await page.textContent(".clock .count strong")).split(" of ")[1]), drives.cars.length);
  /* Each line ends with its empty-road time in hundredths of a minute. The file also says how to turn that into usual traffic. */
  const there = (plan, m) => drives.cars.filter((c) => drives.start + (drives.slope * c[plan].at(-1)) / 100 <= m).length, shown = () => page.textContent(".clock .count strong").then((t) => count(t.split(" of ")[0]));
  for (const [plan, name, n] of [[1, "open", 1], [2, "closed", 2]]) {
    await page.click(`.clock .switch button:nth-child(${n})`);
    assert.equal(await fact(page, "plan"), name);
    for (const m of [5, 10, 15, 20]) {
      await slide(page, ".clock input", m);
      await until(page, (m) => document.querySelector(".clock .minute b").textContent === String(m), m, `the clock at ${m}`);
      const got = await shown(), low = there(plan, m - 0.1), high = there(plan, m + 0.1);
      assert.ok(got >= low && got <= high, `${name} at ${m} minutes shows ${got} cars, the file has ${low} to ${high}`);
    }
  }
}

async function piles(page) {
  await go(page, "next");
  assert.deepEqual(await page.$$eval(".piles b", (all) => all.map((b) => b.textContent)), ["37,443", "16,593", "8,781", "5,739"]);
  await page.focus(".piles li:nth-child(2) button");
  await page.keyboard.press("Enter");
  assert.equal(await page.getAttribute(".piles li:nth-child(2) button", "aria-pressed"), "true");
}

async function guess(page) {
  await go(page, "guess");
  await slide(page, "#guess", 14);
  assert.ok((await page.textContent(".dial output")).includes("14"));
  await page.click("#check");
  await until(page, () => document.querySelector(".guess h2").textContent.includes("It takes about 17"), null, "the answer to the guess");
  const rows = await page.$$eval(".eight button", (all) => all.map((b) => [...b.querySelectorAll("b")].map((n) => Number(n.textContent))));
  assert.equal(rows.length, 8);
  for (const [report, real] of rows) assert.ok(real > report, `the report said ${report}, usual traffic says ${real}`);
  await page.click(".eight button:nth-child(5)");
  assert.equal(await fact(page, "route"), 4);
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

/** What to do next: the visitor's own sentence is in the words to say, and the button copies all of them. */
async function act(page) {
  await page.fill("#own", "My son has asthma.");
  await go(page, "act", 0.4);
  const said = await page.$$eval(".act blockquote p", (all) => all.map((p) => p.textContent));
  for (const f of ["My son has asthma.", "75,430", "Loretto Hospital"]) assert.ok(said.join(" ").includes(f), `${f} is not in the words to say`);
  assert.equal(await page.locator(".act .steps li").count(), 3);
  assert.ok((await page.textContent(".act address")).includes("Springfield, IL 62761"));
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.click(".act .talk button");
  await until(page, () => document.querySelector(".act .talk [role=status]").textContent === "Copied.", null, "copying the words");
  assert.equal((await page.evaluate(() => navigator.clipboard.readText())).replaceAll("\r", ""), said.join("\n\n"));
}

/** The paper: each part fits its frame when zoomed, and a sentence typed beside it lands on it. */
async function paper(page) {
  await page.evaluate(() => document.querySelector(".slot").scrollIntoView({ block: "center" }));
  await page.waitForSelector(".slot .paper", { timeout: 20000 });
  await page.waitForTimeout(900);
  for (const [n, part] of [[2, "map"], [3, "towns"], [4, "next"], [5, "health"], [6, "ask"]]) {
    await page.locator(`.parts button:nth-child(${n})`).evaluate((b) => b.click());
    await page.waitForTimeout(1150);
    const [t, f] = await page.evaluate((p) => [`.slot [data-part=${p}]`, ".slot"].map((q) => { const b = document.querySelector(q).getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; }), part);
    assert.ok(t[0] >= f[0] - 8 && t[1] >= f[1] - 8 && t[2] <= f[2] + 8 && t[3] <= f[3] + 8, `${part} does not fit its frame: ${t.map(Math.round)} in ${f.map(Math.round)}`);
  }
  await page.fill("#own", "My grandmother lives here.");
  assert.ok((await page.locator(".slot [data-part=own]").evaluate((el) => el.value ?? el.textContent + [...el.querySelectorAll("textarea")].map((t) => t.value))).includes("My grandmother lives here."));
  await page.locator(".parts button:nth-child(1)").evaluate((b) => b.click());
}

async function solids(page) {
  await go(page, "checks", 0.5);
  await page.waitForTimeout(1600);
  const chart = page.locator(".checks canvas"), plain = (await chart.screenshot()).toString("base64");
  await page.click("#misses");
  assert.equal(await page.getAttribute("#misses", "aria-pressed"), "true");
  await page.waitForTimeout(700);
  assert.notEqual((await chart.screenshot()).toString("base64"), plain, "showing the misses changed nothing");
  await page.click("#misses");
  const b = await chart.boundingBox();
  await page.evaluate(([x, y]) => { const c = document.querySelector(".checks canvas"); c.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: x, clientY: y, pointerType: "mouse" })); }, [b.x + b.width * 0.32, b.y + b.height * 0.68]);
  await until(page, () => /^We estimated \d+ minutes\. Real trips took \d+\.$/.test(document.querySelector(".read").textContent), null, "a dot saying its two times");
  await go(page, "limits", 0.5);
  const open = () => page.$$eval(".limits button", (all) => all.map((b) => b.getAttribute("aria-expanded")).join());
  await page.click(".limits li:nth-child(3) button, .limits div:nth-child(3) > h3 button");
  assert.equal((await open()).split(",").filter((v) => v === "true").length, 1, "one answer open at a time");
  assert.equal(await page.locator(".limits [id^=limit-]:not([inert])").count(), 1);
}

/** Going straight to the race from the open hospital closes it on the way, and the race still runs. */
async function jump(page) {
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await until(page, () => window.show.facts.now.scene === "hero", null, "the top of the page");
  await page.click("#reopen");
  await until(page, () => !window.show.facts.now.closed, null, "opening it before the jump");
  await go(page, "home");
  await until(page, () => window.show.facts.now.closed && window.show.act.race >= window.show.facts.now.home.after, null, "the race running after a jump");
}

async function menu(page) {
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await until(page, () => window.show.facts.now.scene === "hero", null, "the top of the page");
  await page.click(".top nav .menu-button");
  assert.equal(await page.locator(".menu li").count(), 11);
  await page.keyboard.press("Escape");
  await until(page, () => !document.querySelector(".menu").open, null, "Escape closing the menu");
  assert.ok(await page.evaluate(() => document.activeElement.classList.contains("menu-button")), "focus was lost after the menu");
  await page.click(".top nav .menu-button");
  await page.waitForTimeout(900);
  await page.click(".menu a[href='#report']");
  await until(page, () => window.show.facts.now.scene === "guess" && !document.querySelector(".menu").open, null, "the menu taking you there");
}

async function pictures(page) {
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { scrollTo({ top: y, behavior: "instant" }); await new Promise((r) => setTimeout(r, 25)); } });
  /* The cities further along the row load when you get to them. */
  await page.evaluate(async () => { const row = document.querySelector(".cities ul"); row.scrollIntoView({ block: "center", behavior: "instant" }); for (let x = 0; x <= row.scrollWidth; x += 300) { row.scrollLeft = x; await new Promise((r) => setTimeout(r, 60)); } });
  await until(page, () => [...document.images].every((i) => i.complete && i.naturalWidth > 0), null, "every picture loading");
}

async function landing(name, options, query, parts) {
  const page = await open(front + query, options), touch = !!options.hasTouch;
  await facts(page);
  await hold(page, touch);
  if (parts !== "acts") await everyScene(page, query.includes("full"));
  if (parts !== "scenes") { await care(page); await race(page, !touch); await clock(page); await piles(page); await guess(page); await clinics(page); await paper(page); await act(page); await solids(page); await jump(page); await menu(page); await pictures(page); }
  done(name);
  return page;
}

/** From one page to the other and back, with the curtain and the motion setting. */
async function between() {
  const page = await open(`${front}?motion=full`, desktop);
  const lifted = () => until(page, () => getComputedStyle(document.querySelector(".curtain")).visibility === "hidden", null, "the curtain opening");
  await page.evaluate(() => document.querySelector("#own").scrollIntoView({ block: "center" }));
  await page.fill("#own", "Our bus does not go to Roseland.");
  await page.click(".hearing .actions a");
  await page.waitForFunction(() => document.querySelector("#sheet")?.open, null, { timeout: 45000 });
  assert.ok((await page.innerText("#paper h1")).includes("68,556"));
  assert.ok((await page.locator("#paper textarea").inputValue()).includes("Our bus does not go to Roseland."), "the sentence did not come along");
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
  assert.equal(await fact(page, "flat"), true);
  await facts(page);
  await hold(page, false);
  for (const scene of ["care", "home", "clock", "next", "guess", "fix", "end"]) {
    await go(page, scene);
    await until(page, () => { const i = document.querySelector("img.still"); return i.complete && i.naturalWidth > 0; }, null, `the picture of ${scene}`);
  }
  await care(page); await race(page, false); await clock(page); await guess(page); await clinics(page); await paper(page);
  done("the front page without 3D");
  await tool("chicago", desktop, "", flat);
  await flat.close();
}

/** Scrolls the whole page with the mouse wheel and looks at every frame for the things that make scrolling feel broken. */
async function scrolling(down) {
  const page = await open(`${front}?motion=full`, { ...desktop });
  await page.waitForTimeout(3000);
  if (!down) { await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" })); await page.waitForTimeout(1500); }
  await page.mouse.move(720, 450);
  await page.evaluate((down) => {
    const seen = window.seen = { wrongWay: 0, twoParts: [], restarts: {}, clockStuck: 0, clock: 0, labels: 0, frames: 0 }, sticks = [...document.querySelectorAll(".stick")], input = document.querySelector(".slide input");
    let y = scrollY, minute = +input.value, moving = "", before = 0;
    const look = () => {
      const step = scrollY - y, now = +input.value, scene = window.show.facts.now.scene;
      if (down ? step < -1 : step > 1) seen.wrongWay++;
      /* The slider is one frame behind the page, so a first step does not count. */
      if (step && before && now > 0.2 && now < 19.8) { seen.clock++; if (now === minute) seen.clockStuck++; }
      if (Math.abs(step) > 1 && document.querySelector(".cursor.on")) seen.labels++;
      const shown = sticks.filter((s) => { const b = s.getBoundingClientRect(); return +getComputedStyle(s).opacity > 0.1 && b.top < innerHeight - 1 && b.bottom > 1; });
      if (shown.length > 1 && ["hero", "home", "clock", "next", "guess"].includes(scene)) seen.twoParts.push(scene);
      /* A headline that starts over while its part is in full view. */
      const top = shown.length === 1 && +getComputedStyle(shown[0]).opacity > 0.99 && scene !== "limits" && scene !== "end" ? shown[0].querySelector("h1, h2") : null, line = top?.querySelector(".line");
      const name = line && new DOMMatrix(getComputedStyle(line).transform).m42 > 8 ? top.textContent : "";
      if (name && name !== moving) seen.restarts[name] = (seen.restarts[name] ?? 0) + 1;
      moving = name; before = step; y = scrollY; minute = now; seen.frames++;
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  }, down);
  const end = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  for (let i = 0; i < 400; i++) { await page.mouse.wheel(0, down ? 120 : -120); await page.waitForTimeout(i % 7 ? 60 : 200); const y = await page.evaluate(() => scrollY); if (down ? y > end - 3 : y < 1) break; }
  const seen = await page.evaluate(() => window.seen), way = down ? "down" : "up";
  assert.ok(seen.frames > 300 && seen.clock > 20, `too few frames to judge scrolling ${way}: ${seen.frames}, ${seen.clock}`);
  const faults = [];
  if (seen.wrongWay) faults.push(`the page moved against the wheel in ${seen.wrongWay} frames`);
  if (seen.twoParts.length) faults.push(`words of two parts showed at once in ${seen.twoParts.length} frames (${[...new Set(seen.twoParts)]})`);
  if (seen.clockStuck) faults.push(`the clock stood still in ${seen.clockStuck} of ${seen.clock} frames`);
  if (seen.labels) faults.push(`the pointer's label stayed on in ${seen.labels} moving frames`);
  for (const [name, times] of Object.entries(seen.restarts)) if (times > 1) faults.push(`"${name}" started over ${times} times`);
  assert.deepEqual(faults, [], `scrolling ${way}: ${faults.join("; ")}`);
  if (down) {
    /* The wheel glides on for a moment, and a jump during that would be undone. */
    await page.waitForTimeout(1500);
    /* Opening the hospital again halfway down must hold, until the visitor moves on. */
    await go(page, "hero", 0.7);
    await until(page, () => window.show.facts.now.closed, null, "the hospital being closed halfway down");
    await page.waitForTimeout(600);
    await page.click("#reopen");
    await page.waitForTimeout(1500);
    assert.equal(await fact(page, "closed"), false, "it closed again by itself");
    await go(page, "home", 0.4);
    await until(page, () => window.show.facts.now.closed, null, "closing once the visitor moves on");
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
