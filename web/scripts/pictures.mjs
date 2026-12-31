/* Renders every still picture on the site from its own 3D city. The gallery uses them, the printed page uses the map,
   and browsers that can't draw 3D get the rest.
   Usage, with `npm run dev` running: PW=<path to playwright-core> node scripts/pictures.mjs http://localhost:5190/ [front] [phone] [cities] [map] */
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
const { chromium } = createRequire(import.meta.url)(process.env.PW);
const base = process.argv[2], only = process.argv.slice(3);
const browser = await chromium.launch({ channel: "msedge", headless: true, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
for (const dir of ["cities", "stills"]) await mkdir(new URL(`../public/${dir}/`, import.meta.url), { recursive: true });

/** Saves a PNG or a data address as WebP. The browser does the converting. */
async function save(page, file, source, quality = 0.8) {
  const data = await page.evaluate(async ({ source, quality }) => {
    const image = new Image(), pad = document.createElement("canvas");
    image.src = source;
    await image.decode();
    pad.width = image.naturalWidth; pad.height = image.naturalHeight;
    pad.getContext("2d").drawImage(image, 0, 0);
    return pad.toDataURL("image/webp", quality);
  }, { source, quality });
  await writeFile(new URL(`../public/${file}`, import.meta.url), Buffer.from(data.split(",")[1], "base64"));
  console.log(file, Math.round((data.length * 0.75) / 1024), "KB");
}
const shot = async (page) => `data:image/png;base64,${(await page.screenshot()).toString("base64")}`;
const bare = (page) => page.addStyleTag({ content: ".page, .tags, .shade, .loader { visibility: hidden !important; } .page * { visibility: hidden !important; } .world { visibility: visible !important; }" });

/* The site lowers its resolution when frames are slow. Pictures always need the full one. */
const full = (page, world) => page.evaluate((path) => { new Function(`${path}.simplify = () => {}`)(); }, world);

/* name, part of the page, how far through it, what to do there, seconds to wait */
const VIEWS = [
  ["open", "hero", 0, "", 2.5], ["closed", "hero", 0, "show.close()", 7], ["care", "care", 0.1, "", 5], ["home", "home", 0.5, "", 9], ["clock-open", "clock", 0.5, "show.setPlan('open')", 2.5],
  ["clock", "clock", 0.5, "show.setPlan('closed')", 2.5], ["next", "next", 0.5, "", 3], ["guess", "guess", 0.5, "", 3], ["fix", "fix", 0.5, "", 3], ["fixed", "fix", 0.5, "show.pickClinic(0)", 5], ["end", "end", 1, "", 4],
];
async function front(viewport, deviceScaleFactor, suffix, views) {
  const page = await browser.newPage({ viewport, deviceScaleFactor });
  await page.goto(`${base}?motion=full&quality=1`);
  await page.waitForFunction("window.ready", null, { timeout: 40000 });
  await bare(page);
  await full(page, "window.show.world");
  for (const [name, scene, at, act, wait] of views) {
    await page.evaluate(([scene, at]) => scrollTo(0, window.show.place(scene, at)), [scene, at]);
    await page.waitForTimeout(300);
    if (act) await page.evaluate((code) => { new Function("show", code)(window.show); }, act);
    await page.waitForTimeout(wait * 1000);
    await save(page, `stills/${name}${suffix}.webp`, await shot(page), 0.78);
  }
}

/** One city at night with one hospital closed. */
async function city(key, hospital, eye) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 1500 } });
  await page.goto(`${base}try.html?motion=full&quality=1#${key}`);
  await page.waitForFunction(() => window.ready, null, { timeout: 60000 });
  await full(page, "window.atlas.world");
  await page.waitForTimeout(3800);
  await bare(page);
  await page.evaluate(({ hospital }) => {
    const { city } = window.atlas, index = city.hospitals.findIndex((h) => h.name.includes(hospital));
    if (index < 0) throw new Error(`no ${hospital}: ${city.hospitals.map((h) => h.name)}`);
    window.atlas.close([index], index);
  }, { hospital });
  await page.waitForTimeout(6200);
  await page.evaluate(({ eye }) => { const { world } = window.atlas; Object.assign(world.eye, { shift: 0, lift: 0 }, eye, { x: world.eye.x + (eye.x ?? 0), y: world.eye.y + (eye.y ?? 0) }); world.dirty = true; }, { eye });
  await page.waitForTimeout(500);
  await save(page, `cities/${key}.webp`, await shot(page), 0.8);
  await page.close();
}

/** The map on the printed page, with only MetroSouth closed. */
async function map() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(`${base}try.html?motion=full&quality=1#chicago`);
  await page.waitForFunction(() => window.ready, null, { timeout: 60000 });
  await page.waitForTimeout(4000);
  const picture = await page.evaluate(async () => {
    const { atlas } = window, { outcome } = await import("/src/shared/model.ts"), metro = atlas.gone();
    atlas.gone = () => [];
    return atlas.snapshot(metro, outcome(atlas.city, metro, { traffic: atlas.city.traffic }));
  });
  await save(page, "metrosouth-map.webp", picture, 0.86);
  await page.close();
}

const jobs = {
  front: () => Promise.all([front({ width: 1600, height: 1000 }, 1, "", VIEWS.slice(0, 5)), front({ width: 1600, height: 1000 }, 1, "", VIEWS.slice(5))]),
  phone: () => Promise.all([front({ width: 430, height: 860 }, 2, "-phone", VIEWS.slice(0, 5)), front({ width: 430, height: 860 }, 2, "-phone", VIEWS.slice(5))]),
  cities: () => Promise.all([
    city("chicago", "Little Company", { distance: 5200, turn: -34, tilt: 32 }), city("sf", "Zuckerberg", { distance: 4300, turn: -148, tilt: 24, y: 700 }),
    city("houston", "Greater Heights", { distance: 5600, turn: 178, tilt: 30 }), city("fresno", "Community Regional", { distance: 6200, turn: -20, tilt: 42 }), city("nyc", "Lower Manhattan", { distance: 3600, turn: 34, tilt: 23, x: 300, y: 500 }),
  ]),
  map,
};
for (const name of only.length ? only : Object.keys(jobs)) await jobs[name]();
await browser.close();
