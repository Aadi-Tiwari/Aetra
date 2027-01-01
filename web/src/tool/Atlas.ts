/* The map in the tool: five cities, and any hospital in them closed. React owns the words and the numbers. */

import type * as THREE from "three";
import { gsap } from "../shared/gsap.ts";
import { loadCity, loadMeta, loadSpot, loadSurfaces } from "../shared/load.ts";
import { type City, hospitalsInView, indexOf, openCity, type Outcome, usual } from "../shared/model.ts";
import { MOTION } from "../shared/motion.ts";
import type { PaperDetails } from "../shared/Paper.tsx";
import { sound } from "../shared/sound.ts";
import type { Street } from "../shared/talk.ts";
import { Labels, type Tag } from "../world/Labels.ts";
import { shared } from "../world/shared.ts";
import { World } from "../world/World.ts";
import { type CityKey, facing, START } from "./cities.ts";

const NONE = -9, FAR = 32000;
/** The camera is this close, in metres, before a hospital's own photo is worth loading. */
const CLOSE = 3000;
/** Evening before a closure, night after it. */
const DUSK = 0.62;
/** How far the camera stands from the hospital in question, in metres. */
const NEAR = 4600;
const time = (seconds: number) => (MOTION ? seconds : 0);
const slots = (list: number[]) => [0, 1, 2].map((i) => list[i] ?? NONE) as [number, number, number];
const narrow = () => innerWidth <= 820;
/** The words take the rest of the screen. tool.css draws the keyboard's cross at this same point. */
const aside = () => (narrow() ? { shift: 0, lift: 0.2 } : { shift: 0.16, lift: -0.06 });
/** A press that moves less than this, in pixels, is a click and not a drag. */
const STILL = 6;
const MINE = "My street";
/** What the keys do to the map: pixels to move it by, and how much farther away the camera goes. */
const KEYS: Record<string, [number, number]> = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] };
const ZOOM: Record<string, number> = { "+": 0.7, "=": 0.7, "-": 1.4 };
/** Minutes to an emergency room, and what they were if that is different. */
const reach = ({ before, after }: Street) => { const a = Math.round(before), b = Math.round(after); return `${b} min to an emergency room${b > a ? `, was ${a}` : ""}`; };
/** A point on the map, in metres from its middle. */
export interface Spot { x: number; y: number }
const BIG = ["Houston", "Fresno", "San Francisco", "New York", "Chicago"];

export class Atlas {
  world: World | null = null;
  key: CityKey | null = null;
  city: City | null = null;
  closed: number[] = [];
  /** The hospital the page asks about. */
  chosen = -1;
  /** What the street under the pointer says. */
  onUnder: (text: string) => void = () => {};
  private onPick: (index: number) => void = () => {};
  /** The visitor's own street. It is never stored or sent anywhere. */
  mine: Spot | null = null;
  onMine: (spot: Spot | null) => void = () => {};
  /** Says that the last click found no street. */
  onMiss: (missed: boolean) => void = () => {};
  /** The city is drawn and can be used. */
  ready = false;
  /** Counts the cities that were asked for, so that an older one still loading knows it is too late. */
  private asked = 0;
  /** Hospitals on the map that are somebody's closest. MetroSouth is one of them, so what its closure did can be seen here too. */
  get hospitals() { return this.city ? hospitalsInView(this.city).filter((h) => h.people) : []; }
  /** What a click on a hospital's name on the map does. */
  whenPicked(act: (index: number) => void) { this.onPick = act; }
  private act = { night: 0, loss: 0, front: 0, wave: 0, rise: FAR };
  private at = { x: 0, y: 0 };
  private labels: Labels;
  private pointer = { x: -1, y: -1 };
  private quiet = 0;
  /** Skies and surfaces are loaded once, for every city. */
  private dressed = false;
  /** The hospital whose photo is on the ground, or on its way. */
  private spot = "";
  /** The side the camera is on, or still turning to. */
  private side = 0;
  /** The side every hospital is seen from if it can be: the city's own, until the visitor turns the map. */
  private home = 0;

  constructor(canvas: HTMLCanvasElement | null, tags: HTMLElement, quality: number) {
    if (canvas) this.world = new World(canvas, quality);
    this.labels = new Labels(tags);
  }

  /** MetroSouth is already closed on today's Chicago map, unless the question is about MetroSouth. */
  gone() {
    const metro = this.key === "chicago" && this.city ? indexOf(this.city, "metrosouth") : -1;
    return metro < 0 || metro === this.chosen ? [] : [metro];
  }

  /** Loads a city. Answers false if the visitor picked another one before it was ready. */
  async open(key: CityKey, progress: (share: number) => void) {
    const { world } = this, asked = ++this.asked;
    this.key = key;
    this.ready = false;
    const sharp = (world?.quality ?? 0) > 0.6, [data, surfaces] = world ? await Promise.all([loadCity(key, progress, sharp), this.dressed ? null : loadSurfaces(sharp)]) : [null, null], meta = data?.meta ?? await loadMeta(key);
    if (asked !== this.asked) return false;
    this.city = openCity(meta);
    this.closed = [];
    const { id, turn, tilt } = START[key];
    this.chosen = indexOf(this.city, id);
    this.mine = null;
    this.onMine(null);
    this.onMiss(false);
    if (!world || !data) return this.ready = true;
    if (surfaces) { world.dress(surfaces); this.dressed = true; }
    this.spot = "";
    gsap.killTweensOf(shared.uSpotAt.value);
    await world.show(data);
    await world.prepare();
    if (asked !== this.asked) return false;
    world.hospitals = 1;
    gsap.killTweensOf([world.eye, this.act]);
    Object.assign(this.act, { night: DUSK, loss: 0, front: 0, wave: 0, rise: MOTION ? 0 : FAR });
    const h = this.city.hospitals[this.chosen], to = { turn, tilt, x: h.x, y: h.y, distance: NEAR * (narrow() ? 1.25 : 1), ...aside() };
    this.home = this.side = turn;
    Object.assign(world.eye, to, MOTION ? { distance: to.distance * 1.5, turn: to.turn - 26 } : {});
    gsap.to(world.eye, { turn, distance: to.distance, duration: time(3.4), ease: "expo.out" });
    gsap.to(this.act, { rise: FAR, duration: time(3.6), ease: "power2.in" });
    world.street.uBase.value.set(...slots(this.gone()));
    this.tag();
    return this.ready = true;
  }

  /** Flies to a hospital. */
  choose(index: number) {
    const { world, city } = this;
    /* The last city's names can still be clicked while the next one is built. */
    if (!this.ready) return;
    this.chosen = index;
    this.onMiss(false);
    if (this.closed.length) this.close([]); else this.tag();
    if (!world || !city) return;
    world.street.uBase.value.set(...slots(this.gone()));
    const h = city.hospitals[index], { eye } = world, side = facing(h, world.meta.half, this.home);
    /* The camera turns the shorter way round. */
    this.side = side + 360 * Math.round((eye.turn - side) / 360);
    gsap.to(eye, { x: h.x, y: h.y, turn: this.side, distance: NEAR * (narrow() ? 1.25 : 1), duration: time(1.8), ease: "power3.inOut", overwrite: true });
  }

  close(list: number[], last?: number) {
    const { world, act, city } = this;
    this.closed = list;
    this.onMiss(false);
    this.tag();
    if (!world || !city) return;
    world.street.uNow.value.set(...slots([...this.gone(), ...list]));
    gsap.killTweensOf(act, "night,loss,front,wave");
    if (!list.length) { gsap.to(act, { night: DUSK, loss: 0, wave: 0, duration: time(0.9), ease: "power2.inOut" }); sound.rise(); return; }
    gsap.to(act, { night: 1, duration: time(1.6), ease: "power2.inOut" });
    if (last === undefined) return;
    const h = city.hospitals[last];
    this.at = { x: h.x, y: h.y };
    world.street.uLossAt.value.set(h.x, h.y, 0);
    sound.thump();
    gsap.to(act, { loss: 1, duration: time(0.4) });
    gsap.fromTo(act, { front: 0 }, { front: FAR, duration: time(5.5), ease: "power2.in" });
    gsap.fromTo(act, { wave: 0 }, { wave: 1, duration: time(3), ease: "power1.out" });
    /* A touch on the map may have stopped the camera halfway. */
    gsap.to(world.eye, { x: h.x, y: h.y, turn: this.side, distance: 8600, duration: time(2.4), ease: "power3.inOut", overwrite: "auto" });
  }

  private tag() {
    const { city, closed } = this;
    if (!city) return;
    this.quiet = 0;
    this.labels.set([
      ...this.hospitals.map((h): Tag => {
        /* The name of a closed hospital lies over the streets that were closest to it. It lets a click through to them. */
        const shut = closed.includes(h.index), now = !shut && h.index === this.chosen;
        return { id: h.id, x: h.x, y: h.y, up: 20, title: h.name, note: shut ? "Closed" : h.id === "metrosouth" ? "Closed in 2019" : "", kind: shut ? "shut" : now ? "pick now" : "pick", rank: shut || now ? 9 : 4, pick: shut ? undefined : () => this.onPick(h.index) };
      }),
      ...this.myTag(),
      ...city.labels.filter((p) => !BIG.includes(p.name) && !p.name.includes("Community Board")).slice(0, 40).map((p): Tag => ({ id: `p-${p.name}`, x: p.x, y: p.y, title: p.name, kind: "place", rank: 1 })),
    ]);
  }

  /** What this closure does to the street at a point. */
  street(spot: Spot): Street | null {
    const { world, city } = this, gone = this.gone();
    if (!this.ready) return null;
    const was = world?.streets.nearest(spot.x, spot.y, gone), now = world?.streets.nearest(spot.x, spot.y, [...gone, ...this.closed]);
    if (!city || !was || !now || now.hospital < 0) return null;
    /* Nobody gets to an emergency room in 0 minutes, not even from next door. */
    const say = (m: number) => Math.max(1, city.traffic ? usual(city.traffic, m) : m);
    return { before: say(was.minutes), after: say(now.minutes), next: city.hospitals[now.hospital].name };
  }

  private myTag(): Tag[] {
    const { mine } = this, street = mine && this.street(mine);
    return street ? [{ id: "mine", ...mine, title: MINE, note: reach(street), kind: "home own", rank: 12, dot: true }] : [];
  }

  /** Marks the street closest to a point of the screen, or takes the mark off. */
  mark(at: { x: number; y: number } | null) {
    const { world } = this;
    /* While the next city is built, the last one is still on the screen. */
    if (!world || (at && !this.ready)) return;
    const spot = at && world.under(at.x, at.y), near = spot && world.streets.nearest(spot.x, spot.y, []);
    this.onMiss(!!at && !near);
    /* Water, parks and the towns next door have no street here. A click there keeps the one that was picked. The panel says so and grows, so the names make room for it. */
    if (at && !near) { this.quiet = 0; return; }
    this.mine = near ? { x: near.x, y: near.y } : null;
    if (near) sound.tick();
    this.onMine(this.mine);
    this.tag();
    this.place(world);
    this.read();
  }

  private place(world: World) {
    const was = this.labels.shows("mine");
    this.labels.place(world, [...document.querySelectorAll("[data-words]")].map((el) => el.getBoundingClientRect()));
    if (this.labels.shows("mine") !== was) this.read();
  }

  /** Swaps in the sharp photo of the hospital the camera has come down to. */
  private async look() {
    const { world, city, key } = this;
    if (!world || !city || !key || world.eye.distance > CLOSE) return;
    const { x, y } = world.eye, far = (h: { x: number; y: number }) => Math.hypot(h.x - x, h.y - y);
    const here = city.hospitals.filter((h) => h.inside).sort((a, b) => far(a) - far(b))[0], now = city.hospitals.find((h) => h.id === this.spot);
    /* It has to be clearly closer than the last one, so two neighbours do not take turns. */
    if (!here || here.id === this.spot || far(here) > 900 || (now && far(here) > far(now) - 120)) return;
    const wanted = this.spot = here.id, fade = (w: number) => gsap.to(shared.uSpotAt.value, { w, duration: time(0.4), ease: "power1.inOut" });
    /* The city's wider photos stay on the ground if this one cannot be loaded. */
    const [image] = await Promise.all([loadSpot(key, wanted, world.quality > 0.6).catch(() => null), fade(0)]);
    if (!image || this.key !== key || this.spot !== wanted) return;
    world.lay(image, here.x, here.y, 0);
    fade(1);
    this.quiet = 0;
  }

  /* ---------- every frame ---------- */

  tick = (_: number, ms: number) => {
    const { world, act } = this;
    if (!world?.meta || world.preparing || document.hidden) return;
    const busy = gsap.isTweening(act) || gsap.isTweening(world.eye) || gsap.isTweening(shared.uSpotAt.value);
    if (busy) this.quiet = 0;
    /* Nothing moves by itself here, so a still map is not drawn again. */
    if (!busy && !world.dirty && ++this.quiet > 3) return;
    if (busy) world.watch(ms);
    const u = world.street;
    shared.uNight.value = act.night;
    shared.uRise.value = act.rise;
    shared.uWave.value.set(this.at.x, this.at.y, act.wave * 9000, act.wave > 0 && act.wave < 1 ? (1 - act.wave) ** 1.5 : 0);
    world.moving = act.rise < FAR * 0.8 || (act.wave > 0 && act.wave < 0.7);
    u.uCare.value = 0;
    u.uLoss.value = act.loss;
    u.uLossFront.value = act.front;
    world.draw();
    void this.look();
    this.place(world);
    /* The map also moves under a pointer that rests. */
    if (this.pointer.x >= 0) this.read();
  };

  /** The canvas can be taller than the window, because a phone slides its toolbar over it. */
  resize() {
    this.world?.resize();
    if (this.world && this.ready) Object.assign(this.world.eye, aside());
    this.quiet = 0;
  }

  /* ---------- the pointer ---------- */

  zoom(by: number) {
    const { world } = this;
    if (!world) return;
    gsap.to(world.eye, { distance: Math.min(world.meta.half * 1.15, Math.max(420, world.eye.distance * by)), duration: time(0.35), ease: "power3.out", overwrite: "auto" });
    world.dirty = true;
  }

  private read() {
    const { world, pointer, mine } = this, spot = pointer.x >= 0 ? world?.under(pointer.x, pointer.y) : null, street = spot && this.street(spot), mark = mine && world?.project(mine.x, mine.y);
    /* The marked street already shows its minutes, and the note at the pointer would only repeat them. */
    const same = mark && this.labels.shows("mine") && Math.hypot(pointer.x - mark.x, pointer.y - mark.y) < 44;
    this.onUnder(street && !same ? reach(street) : "");
  }

  /** Moves the map by pixels on the screen. */
  private slide({ eye, height, meta }: World, dx: number, dy: number) {
    const a = (eye.turn * Math.PI) / 180, k = (eye.distance / height) * 0.55, limit = meta.half * shared.uBrink.value;
    const right = -dx * k, up = (dy * k) / Math.max(0.35, Math.sin((eye.tilt * Math.PI) / 180));
    /* Zooming out moves the limit in. A camera that is already past it stays where it is. */
    const within = (now: number, by: number) => { const most = Math.max(limit, Math.abs(now)); return Math.min(most, Math.max(-most, now + by)); };
    eye.x = within(eye.x, right * Math.cos(a) - up * Math.sin(a));
    eye.y = within(eye.y, right * Math.sin(a) + up * Math.cos(a));
  }

  /** Click to mark a street, drag to move, pinch or scroll to zoom, right-drag or shift-drag to turn. The arrow keys, plus, minus and Enter do the same for the middle of the view. */
  dragging(pad: HTMLElement) {
    const { world } = this;
    if (!world) return () => {};
    const held = new Map<number, [number, number]>(), stop = new AbortController(), { signal } = stop;
    let apart = 0;
    /** Where a press began, for as long as it can still be a click. */
    let press: [number, number] | null = null;
    pad.addEventListener("pointerdown", (e) => {
      pad.setPointerCapture(e.pointerId);
      held.set(e.pointerId, [e.clientX, e.clientY]);
      press = held.size === 1 && e.button === 0 && !e.shiftKey ? [e.clientX, e.clientY] : null;
      gsap.killTweensOf(world.eye);
    }, { signal });
    for (const n of ["pointerup", "pointercancel"] as const) pad.addEventListener(n, (e) => {
      held.delete(e.pointerId);
      apart = 0;
      if (n === "pointerup" && press) this.mark({ x: e.clientX, y: e.clientY });
      press = null;
    }, { signal });
    pad.addEventListener("pointerleave", () => { this.pointer.x = -1; this.read(); }, { signal });
    pad.addEventListener("pointermove", (e) => {
      const from = held.get(e.pointerId), mouse = e.pointerType === "mouse";
      if (mouse) Object.assign(this.pointer, { x: e.clientX, y: e.clientY });
      if (!from) { if (mouse) this.read(); return; }
      /* A hand is never quite still, so the map waits until the press is clearly a drag. */
      if (press && Math.hypot(e.clientX - press[0], e.clientY - press[1]) < STILL) return;
      press = null;
      const dx = e.clientX - from[0], dy = e.clientY - from[1], { eye } = world;
      held.set(e.pointerId, [e.clientX, e.clientY]);
      if (held.size === 2) {
        const [a, b] = [...held.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (apart) { eye.distance = Math.min(world.meta.half * 1.15, Math.max(420, (eye.distance * apart) / d)); world.dirty = true; }
        apart = d;
        return;
      }
      if (e.buttons === 2 || e.shiftKey) { this.home = this.side = eye.turn -= dx * 0.25; eye.tilt = Math.min(80, Math.max(12, eye.tilt + dy * 0.2)); } else this.slide(world, dx, dy);
      world.dirty = true;
    }, { signal });
    pad.addEventListener("keydown", (e) => {
      const way = KEYS[e.key], by = ZOOM[e.key], pick = e.key === "Enter" || e.key === " ";
      if (!this.ready || e.ctrlKey || e.metaKey || e.altKey || !(way || by || pick)) return;
      e.preventDefault();
      if (way) { gsap.killTweensOf(world.eye); this.slide(world, ...way); world.dirty = true; } else if (by) this.zoom(by); else this.mark(world.project(world.eye.x, world.eye.y));
    }, { signal });
    pad.addEventListener("contextmenu", (e) => e.preventDefault(), { signal });
    pad.addEventListener("wheel", (e) => { e.preventDefault(); this.zoom(Math.exp(e.deltaY * 0.0016)); }, { passive: false, signal });
    return () => stop.abort();
  }

  /* ---------- the picture for the printed page ---------- */

  /** The drawing as a picture, with the visitor's own street marked on it, and how far down that is. */
  private sign(world: World): Pick<PaperDetails, "picture" | "focus"> {
    const { canvas } = world, at = this.mine && world.project(this.mine.x, this.mine.y), sheet = document.createElement("canvas"), pen = sheet.getContext("2d");
    sheet.width = canvas.width;
    sheet.height = canvas.height;
    if (!at?.seen || !pen || at.x < 0 || at.x > canvas.width || at.y < 0 || at.y > canvas.height) return { picture: canvas.toDataURL("image/jpeg", 0.9) };
    pen.drawImage(canvas, 0, 0);
    pen.font = `700 26px ${getComputedStyle(document.body).fontFamily}`;
    const wide = pen.measureText(MINE).width + 24, left = at.x + 20 + wide > canvas.width ? at.x - 20 - wide : at.x + 20;
    pen.fillStyle = "#101820";
    pen.fillRect(left, at.y - 21, wide, 42);
    pen.beginPath();
    pen.arc(at.x, at.y, 11, 0, 7);
    pen.fill();
    pen.lineWidth = 4;
    pen.strokeStyle = pen.fillStyle = "#fff";
    pen.stroke();
    pen.textBaseline = "middle";
    pen.fillText(MINE, left + 12, at.y + 1);
    return { picture: sheet.toDataURL("image/jpeg", 0.9), focus: at.y / canvas.height };
  }

  /** A daylight map of the streets that lost time, from straight above enough to read. */
  snapshot(closed: number[], result: Outcome): Pick<PaperDetails, "picture" | "focus"> {
    const { world, city, mine } = this, street = mine && this.street(mine);
    if (!world || !city) return { picture: null };
    const u = world.street, keep = { ...world.eye }, gone = this.gone(), was = { night: shared.uNight.value, rise: shared.uRise.value, wave: shared.uWave.value.w, care: u.uCare.value, loss: u.uLoss.value, front: u.uLossFront.value, px: u.uMinPx.value };
    const base = u.uBase.value.clone() as THREE.Vector3, now = u.uNow.value.clone() as THREE.Vector3, { half } = world.meta;
    const xs = result.rows.map((r) => r.x), ys = result.rows.map((r) => r.y), limit = half * 0.9;
    const low = (list: number[]) => Math.max(-limit, Math.min(...list)), high = (list: number[]) => Math.min(limit, Math.max(...list));
    const tall = Math.max(5200, high(ys) - low(ys) + 1600, (high(xs) - low(xs) + 1600) / 2.6), distance = Math.min(tall * 1.75, half * 1.3);
    /* Slide the frame back if it would show past the edge of the map. */
    const inside = (v: number, reach: number) => { const room = Math.max(0, half * 0.9 - reach * distance); return Math.max(-room, Math.min(room, v)); };
    Object.assign(world.eye, { x: inside((low(xs) + high(xs)) / 2, 0.76), y: inside((low(ys) + high(ys)) / 2, 0.32), distance, turn: 0, tilt: 66, shift: 0, lift: 0 });
    /* Most of the people affected can live far from the hospital, or from the visitor. Both still have to be on the page. */
    const near = (v: number, to: number, reach: number) => Math.max(to - reach * distance, Math.min(to + reach * distance, v)), keepIn = (p: Spot) => Object.assign(world.eye, { x: near(world.eye.x, p.x, 0.6), y: near(world.eye.y, p.y, 0.2) });
    keepIn(city.hospitals[closed[0]]);
    if (mine && street && Math.round(street.after) > Math.round(street.before)) keepIn(mine);
    world.resize(1424, 510, 1);
    shared.uNight.value = shared.uWave.value.w = u.uCare.value = 0;
    shared.uRise.value = u.uLossFront.value = 90000;
    shared.uPaper.value = 1;
    u.uLoss.value = 1;
    u.uMinPx.value = 2.2;
    u.uBase.value.set(...slots(gone));
    u.uNow.value.set(...slots([...gone, ...closed]));
    world.draw();
    const picture = this.sign(world);
    Object.assign(world.eye, keep);
    shared.uPaper.value = 0;
    shared.uNight.value = was.night; shared.uRise.value = was.rise; shared.uWave.value.w = was.wave;
    u.uCare.value = was.care; u.uLoss.value = was.loss; u.uLossFront.value = was.front; u.uMinPx.value = was.px;
    u.uBase.value.copy(base);
    u.uNow.value.copy(now);
    world.resize();
    world.draw();
    return picture;
  }
}
