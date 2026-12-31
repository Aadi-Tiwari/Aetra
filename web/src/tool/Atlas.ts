/* The map in the tool: five cities, and any hospital in them closed. React owns the words and the numbers. */

import type * as THREE from "three";
import { gsap } from "../shared/gsap.ts";
import { loadCity, loadMeta, loadSpot, loadSurfaces } from "../shared/load.ts";
import { type City, hospitalsInView, indexOf, openCity, type Outcome, usual } from "../shared/model.ts";
import { MOTION } from "../shared/motion.ts";
import { sound } from "../shared/sound.ts";
import { Labels, type Tag } from "../world/Labels.ts";
import { shared } from "../world/shared.ts";
import { World } from "../world/World.ts";
import { type CityKey, START } from "./cities.ts";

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
  /** Hospitals on the map that are somebody's closest. */
  get hospitals() { return this.city ? hospitalsInView(this.city, this.gone()).filter((h) => h.people) : []; }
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
  private slow = 0;
  private counted = 0;

  constructor(canvas: HTMLCanvasElement | null, tags: HTMLElement, quality: number) {
    if (canvas) this.world = new World(canvas, quality);
    this.labels = new Labels(tags);
  }

  /** MetroSouth is already closed on today's Chicago map. */
  gone() { return this.key === "chicago" && this.city ? [indexOf(this.city, "metrosouth")] : []; }

  /** Loads a city. Answers false if the visitor picked another one before it was ready. */
  async open(key: CityKey, progress: (share: number) => void) {
    const { world } = this, wanted = this.key = key;
    const sharp = (world?.quality ?? 0) > 0.6, [data, surfaces] = world ? await Promise.all([loadCity(key, progress, sharp), this.dressed ? null : loadSurfaces(sharp)]) : [null, null], meta = data?.meta ?? await loadMeta(key);
    if (this.key !== wanted) return false;
    this.city = openCity(meta);
    this.closed = [];
    const { id, turn, tilt } = START[key];
    this.chosen = indexOf(this.city, id);
    if (!world || !data) return true;
    if (surfaces) { world.dress(surfaces); this.dressed = true; }
    this.spot = "";
    gsap.killTweensOf(shared.uSpotAt.value);
    world.show(data);
    world.hospitals = 1;
    gsap.killTweensOf([world.eye, this.act]);
    Object.assign(this.act, { night: DUSK, loss: 0, front: 0, wave: 0, rise: MOTION ? 0 : FAR });
    const h = this.city.hospitals[this.chosen], to = { turn, tilt, x: h.x, y: h.y, distance: NEAR * (narrow() ? 1.25 : 1), shift: narrow() ? 0 : 0.16, lift: narrow() ? 0.2 : -0.06 };
    Object.assign(world.eye, to, MOTION ? { distance: to.distance * 1.5, turn: to.turn - 26 } : {});
    gsap.to(world.eye, { ...to, duration: time(3.4), ease: "expo.out" });
    gsap.to(this.act, { rise: FAR, duration: time(3.6), ease: "power2.in" });
    world.street.uBase.value.set(...slots(this.gone()));
    this.tag();
    return true;
  }

  /** Flies to a hospital. */
  choose(index: number) {
    const { world, city } = this;
    this.chosen = index;
    if (this.closed.length) this.close([]); else this.tag();
    if (!world || !city) return;
    const h = city.hospitals[index];
    gsap.to(world.eye, { x: h.x, y: h.y, distance: NEAR * (narrow() ? 1.25 : 1), duration: time(1.8), ease: "power3.inOut", overwrite: true });
  }

  close(list: number[], last?: number) {
    const { world, act, city } = this;
    this.closed = list;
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
    gsap.to(world.eye, { x: h.x, y: h.y, distance: 8600, duration: time(2.4), ease: "power3.inOut", overwrite: true });
  }

  private tag() {
    const { city, closed } = this;
    if (!city) return;
    this.quiet = 0;
    this.labels.set([
      ...this.hospitals.map((h): Tag => {
        const shut = closed.includes(h.index), now = !shut && h.index === this.chosen;
        return { id: h.id, x: h.x, y: h.y, up: 20, title: h.name, note: shut ? "Closed" : "", kind: shut ? "pick shut" : now ? "pick now" : "pick", rank: shut || now ? 9 : 4, pick: () => this.onPick(h.index) };
      }),
      ...city.labels.filter((p) => !BIG.includes(p.name) && !p.name.includes("Community Board")).slice(0, 40).map((p): Tag => ({ id: `p-${p.name}`, x: p.x, y: p.y, title: p.name, kind: "place", rank: 1 })),
    ]);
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
    if (!world?.meta || document.hidden) return;
    const busy = gsap.isTweening(act) || gsap.isTweening(world.eye) || gsap.isTweening(shared.uSpotAt.value);
    if (busy) this.quiet = 0;
    /* Nothing moves by itself here, so a still map is not drawn again. */
    if (!busy && !world.dirty && ++this.quiet > 3) return;
    if (busy && ms < 400) { this.slow += ms; if (++this.counted >= 60) { if (this.slow / this.counted > 30) world.simplify(); this.slow = this.counted = 0; } }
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
    this.labels.place(world, [...document.querySelectorAll("[data-words]")].map((el) => el.getBoundingClientRect()));
  };

  resize() { this.world?.resize(innerWidth, innerHeight); this.quiet = 0; }

  /* ---------- the pointer ---------- */

  zoom(by: number) {
    const { world } = this;
    if (!world) return;
    gsap.to(world.eye, { distance: Math.min(world.meta.half * 1.15, Math.max(420, world.eye.distance * by)), duration: time(0.35), ease: "power3.out", overwrite: true });
    world.dirty = true;
  }

  private read() {
    const { world, city, pointer } = this, spot = pointer.x >= 0 ? world?.under(pointer.x, pointer.y) : null;
    if (!spot || !world || !city) return this.onUnder("");
    const gone = this.gone(), was = world.streets.nearest(spot.x, spot.y, gone), now = world.streets.nearest(spot.x, spot.y, [...gone, ...this.closed]);
    if (!was || !now) return this.onUnder("");
    const say = (m: number) => Math.round(city.traffic ? usual(city.traffic, m) : m), a = say(was.minutes), b = say(now.minutes);
    this.onUnder(b > a ? `${b} min to an emergency room, was ${a}` : `${a} min to an emergency room`);
  }

  /** Drag to move, pinch or scroll to zoom, right-drag or shift-drag to turn. */
  dragging(pad: HTMLElement) {
    const { world } = this;
    if (!world) return () => {};
    const held = new Map<number, [number, number]>(), stop = new AbortController(), { signal } = stop;
    let apart = 0;
    pad.addEventListener("pointerdown", (e) => { pad.setPointerCapture(e.pointerId); held.set(e.pointerId, [e.clientX, e.clientY]); gsap.killTweensOf(world.eye); }, { signal });
    for (const n of ["pointerup", "pointercancel"] as const) pad.addEventListener(n, (e) => { held.delete(e.pointerId); apart = 0; }, { signal });
    pad.addEventListener("pointerleave", () => { this.pointer.x = -1; this.read(); }, { signal });
    pad.addEventListener("pointermove", (e) => {
      const from = held.get(e.pointerId);
      if (!from) { if (e.pointerType === "mouse") { Object.assign(this.pointer, { x: e.clientX, y: e.clientY }); this.read(); } return; }
      const dx = e.clientX - from[0], dy = e.clientY - from[1], { eye } = world;
      held.set(e.pointerId, [e.clientX, e.clientY]);
      if (held.size === 2) {
        const [a, b] = [...held.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (apart) { eye.distance = Math.min(world.meta.half * 1.15, Math.max(420, (eye.distance * apart) / d)); world.dirty = true; }
        apart = d;
        return;
      }
      if (e.buttons === 2 || e.shiftKey) { eye.turn -= dx * 0.25; eye.tilt = Math.min(80, Math.max(12, eye.tilt + dy * 0.2)); } else {
        const a = (eye.turn * Math.PI) / 180, k = (eye.distance / world.height) * 0.55, limit = world.meta.half * shared.uBrink.value;
        const right = -dx * k, up = (dy * k) / Math.max(0.35, Math.sin((eye.tilt * Math.PI) / 180));
        eye.x = Math.min(limit, Math.max(-limit, eye.x + right * Math.cos(a) - up * Math.sin(a)));
        eye.y = Math.min(limit, Math.max(-limit, eye.y + right * Math.sin(a) + up * Math.cos(a)));
      }
      world.dirty = true;
    }, { signal });
    pad.addEventListener("contextmenu", (e) => e.preventDefault(), { signal });
    pad.addEventListener("wheel", (e) => { e.preventDefault(); this.zoom(Math.exp(e.deltaY * 0.0016)); }, { passive: false, signal });
    return () => stop.abort();
  }

  /* ---------- the picture for the printed page ---------- */

  /** A daylight map of the streets that lost time, from straight above enough to read. */
  snapshot(closed: number[], result: Outcome) {
    const { world } = this;
    if (!world) return null;
    const u = world.street, keep = { ...world.eye }, gone = this.gone(), was = { night: shared.uNight.value, rise: shared.uRise.value, wave: shared.uWave.value.w, care: u.uCare.value, loss: u.uLoss.value, front: u.uLossFront.value, px: u.uMinPx.value };
    const base = u.uBase.value.clone() as THREE.Vector3, now = u.uNow.value.clone() as THREE.Vector3, { half } = world.meta;
    const xs = result.rows.map((r) => r.x), ys = result.rows.map((r) => r.y), limit = half * 0.9;
    const low = (list: number[]) => Math.max(-limit, Math.min(...list)), high = (list: number[]) => Math.min(limit, Math.max(...list));
    const tall = Math.max(5200, high(ys) - low(ys) + 1600, (high(xs) - low(xs) + 1600) / 2.6), distance = Math.min(tall * 1.75, half * 1.3);
    /* Slide the frame back if it would show past the edge of the map. */
    const inside = (v: number, reach: number) => { const room = Math.max(0, half * 0.9 - reach * distance); return Math.max(-room, Math.min(room, v)); };
    Object.assign(world.eye, { x: inside((low(xs) + high(xs)) / 2, 0.76), y: inside((low(ys) + high(ys)) / 2, 0.32), distance, turn: 0, tilt: 66, shift: 0, lift: 0 });
    world.resize(1424, 510, 1);
    shared.uNight.value = shared.uWave.value.w = u.uCare.value = 0;
    shared.uRise.value = u.uLossFront.value = 90000;
    shared.uPaper.value = 1;
    u.uLoss.value = 1;
    u.uMinPx.value = 2.2;
    u.uBase.value.set(...slots(gone));
    u.uNow.value.set(...slots([...gone, ...closed]));
    world.draw();
    const picture = world.canvas.toDataURL("image/jpeg", 0.9);
    Object.assign(world.eye, keep);
    shared.uPaper.value = 0;
    shared.uNight.value = was.night; shared.uRise.value = was.rise; shared.uWave.value.w = was.wave;
    u.uCare.value = was.care; u.uLoss.value = was.loss; u.uLossFront.value = was.front; u.uMinPx.value = was.px;
    u.uBase.value.copy(base);
    u.uNow.value.copy(now);
    world.resize(innerWidth, innerHeight);
    world.draw();
    return picture;
  }
}
