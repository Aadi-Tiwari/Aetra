/* Runs the live map in the middle of the page. The scroll position picks the view, and what the visitor does changes it. */

import * as THREE from "three";
import { type DrivesFile, lineFor, placeAt, usualMinutes } from "../shared/drives.ts";
import { gsap } from "../shared/gsap.ts";
import { json, loadCity, loadClinics, loadSurfaces } from "../shared/load.ts";
import { type City, type Outcome, recovery, RISK, stillOver, usual } from "../shared/model.ts";
import { MOTION } from "../shared/motion.ts";
import { clamp, ease, glide, mix } from "../shared/numbers.ts";
import { sound } from "../shared/sound.ts";
import { Store } from "../shared/store.ts";
import { Labels, type Tag } from "../world/Labels.ts";
import { type Landmark, landmark, loadLandmark } from "../world/landmark.ts";
import { Routes } from "../world/routes.ts";
import { shared } from "../world/shared.ts";
import { type Eye, World } from "../world/World.ts";
import { type Mood, PINNED, SCENES, type SceneName, type Stop, STOPS } from "./shots.ts";
import { loadBlueIsland } from "./useBlueIsland.ts";

export interface Home { id: number; before: number; after: number; next: string; /** Minutes by bus and train, open and closed. */ bus: [number | null, number | null] }
export interface Facts {
  /** The map can be used. Without 3D there is a picture in its place. */
  ready: boolean; flat: boolean; failed: boolean;
  scene: SceneName; home: Home | null; clinic: number | null;
  /** What the street under the pointer says. */
  under: string;
}

const FIRST_HOME = 197, NONE = -9, FAR = 17000;
const VIEW = ["x", "y", "distance", "turn", "tilt", "shift", "lift", "loss", "pair", "fix", "right", "foot"] as const satisfies (keyof (Eye & Mood))[];
const BLUE = new THREE.Color("#1f7bff"), RED = new THREE.Color("#ff3b2a");
const narrow = () => innerWidth <= 820;
const time = (seconds: number) => (MOTION ? seconds : 0);

/** A part of the page. `lead` and `tail` are the stretches where its words fade in and out, set in the styles as scroll margins. */
interface Part { top: number; run: number; lead: number; tail: number; el: HTMLElement; pinned: HTMLElement | null; shown: number }

export class Show {
  facts = new Store<Facts>({ ready: false, flat: false, failed: false, scene: "hero", home: null, clinic: null, under: "" });
  world: World | null = null;
  city!: City;
  metro = 0;
  result!: Outcome;
  drives!: DrivesFile;
  /** Values that move on their own time, kept apart from the ones the scroll moves. */
  act = { front: 0, race: 0, heal: 0, dawn: 0, rise: 0 };
  private eye: Eye & Mood = { ...STOPS[0], x: 0, y: 0, distance: 9000, turn: 0, tilt: 46, shift: 0, lift: 0 };
  private stop = 0;
  /** The streets have drawn themselves, which happens the first time the map is on screen. */
  private begun = false;
  private tops = new Map<SceneName, Part>();
  private shade: Partial<Record<"right" | "foot", HTMLElement>> = {};
  private canvas: HTMLCanvasElement | null = null;
  private labels: Labels | null = null;
  private mark: Landmark | null = null;
  private runs: Record<"open" | "closed", Routes> | null = null;
  private pair: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private clinicTimes: ArrayBuffer | null = null;
  private pointer = { x: -1, y: -1, over: false };
  private last = { y: 0, moved: 0 };
  /** Loads the numbers, and the 3D world if there is a canvas to draw it on. */
  async open(canvas: HTMLCanvasElement | null, tags: HTMLElement, shade: HTMLElement, quality: number) {
    if (canvas) this.world = new World(canvas, quality);
    this.canvas = canvas;
    for (const el of shade.children) if (el instanceof HTMLElement) this.shade[el.className as "right"] = el;
    this.labels = new Labels(tags);
    const [blue, drives] = await Promise.all([loadBlueIsland(), json<DrivesFile>("drives.json")]);
    Object.assign(this, { city: blue.city, metro: blue.metro, result: blue.result, drives });
    this.pickHome(FIRST_HOME, false);
    if (this.world) await this.build(this.world);
    this.measure();
    this.facts.set({ ready: true, flat: !this.world });
  }

  private async build(world: World) {
    const { drives } = this, sharp = world.quality > 0.6, [data, surfaces] = await Promise.all([loadCity("chicago", () => {}, sharp), loadSurfaces(sharp)]);
    world.dress(surfaces);
    await world.show(data, (x, y, flag) => Math.hypot(x - 64, y + 51) < 40 && flag > 0);
    const mark = this.mark = await loadLandmark(world.heightAt);
    const made = (plan: "open" | "closed", tone: string) => new Routes(drives, plan, world.heightAt, tone, world.street.uPixel, world.street.uFar);
    this.runs = { open: made("open", "#0a63d8"), closed: made("closed", "#ff3b2a") };
    this.pair = [BLUE, RED].map((c) => { const m = new THREE.Mesh(mark.car, new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(1.6) })); m.visible = false; m.renderOrder = 10; return m; });
    mark.ambulance.visible = false;
    world.scene.add(mark.group, this.runs.open.mesh, this.runs.closed.mesh, ...this.pair);
    world.street.uNow.value.set(this.metro, NONE, NONE);
    world.street.uFocus.value = this.metro;
    shared.uRise.value = 0;
    shared.uNight.value = landmark.uShut.value = 1;
    void loadClinics("chicago").then((times) => { this.clinicTimes = times; if (this.facts.now.clinic !== null) world.streets.setClinic(times, this.facts.now.clinic); });
    await this.warm(world);
  }

  /** Draws everything once out of sight, so nothing has to be prepared when the map arrives. */
  private async warm(world: World) {
    const hidden: THREE.Object3D[] = [];
    world.scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    Object.assign(world.eye, this.eyeOf(STOPS[0]));
    await world.prepare();
    world.draw();
    for (const o of hidden) o.visible = false;
  }

  /** Streets draw outward from the hospital, the buildings come up, and the closure spreads in red. */
  private begin() {
    this.begun = true;
    if (!MOTION) { this.act.rise = FAR * 2; this.act.front = FAR; return; }
    gsap.fromTo(this.act, { rise: 0 }, { rise: FAR * 2, duration: 3.4, ease: "power2.in" });
    gsap.fromTo(this.act, { front: 0 }, { front: FAR, duration: 4.4, delay: 1.2, ease: "power2.in" });
  }

  /* ---------- where the page is ---------- */

  measure() {
    for (const el of document.querySelectorAll<HTMLElement>("[data-scene]")) {
      const scene = el.dataset.scene as SceneName, style = getComputedStyle(el), lead = -parseFloat(style.scrollMarginTop) || 0, tail = -parseFloat(style.scrollMarginBottom) || 0;
      const stick = el.querySelector<HTMLElement>(".stick"), pinned = stick && getComputedStyle(stick).position === "sticky" ? stick : null;
      this.tops.set(scene, { top: el.getBoundingClientRect().top + scrollY + lead, run: Math.max(0, el.offsetHeight - innerHeight - lead - tail), lead, tail, el, pinned, shown: -1 });
    }
  }
  /** How far through a part of the page the visitor is, from 0 to 1. */
  progress(scene: SceneName, y = scrollY) {
    const s = this.tops.get(scene);
    return s ? clamp((y - s.top) / Math.max(1, s.run)) : 0;
  }
  place(scene: SceneName, at = 0) { const s = this.tops.get(scene); return s ? s.top + s.run * at : 0; }

  /** Fits the camera to a set of places on the map. */
  private fit(points: [number, number][], tilt: number, turn: number, side: number): Eye {
    const w = this.world, aspect = w ? w.width / w.height : innerWidth / innerHeight, phone = narrow();
    const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]), low = Math.min, high = Math.max;
    const wide = high(...xs) - low(...xs), tall = high(...ys) - low(...ys), view = 2 * Math.tan(THREE.MathUtils.degToRad(15));
    const distance = high(1500, (tall * Math.sin(THREE.MathUtils.degToRad(tilt))) / (view * (phone ? 0.36 : 0.62)), wide / (view * aspect * (phone ? 0.72 : 0.4)));
    return { x: (high(...xs) + low(...xs)) / 2, y: (high(...ys) + low(...ys)) / 2, distance, turn, tilt, shift: phone ? 0 : side, lift: phone ? 0.22 : 0 };
  }
  private framing(): Eye {
    const car = this.drives.cars[this.facts.now.home?.id ?? FIRST_HOME], points: [number, number][] = [];
    for (const line of [car[1], car[2]]) for (let i = 0; i < line.length; i += 3) points.push([line[i], line[i + 1]]);
    return this.fit(points, 46, -6, -0.21);
  }
  private eyeOf({ eye }: Stop): Eye {
    if (eye === "pair") return this.framing();
    if (!narrow()) return eye;
    /* On a phone the words sit under the picture. */
    return { ...eye, distance: eye.distance * 1.45, shift: 0, lift: 0.2 };
  }

  /** The view for a scroll position. It passes through the stops without slowing down, and rests only where two of them are the same. */
  private target(y: number): Eye & Mood {
    const at = STOPS.map((s) => this.place(s.scene, s.at)), end = STOPS.length - 1;
    let i = 0;
    while (i < end - 1 && at[i + 1] <= y) i++;
    if (!MOTION) {
      /* With motion reduced the view changes from one stop to the next, with a short fade. */
      const stop = y < (at[i] + at[i + 1]) / 2 ? i : i + 1;
      if (stop !== this.stop && this.seen(y)) this.canvas?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: "ease-out" });
      this.stop = stop;
      return { ...STOPS[stop], ...this.eyeOf(STOPS[stop]) };
    }
    const near = [i - 1, i, i + 1, i + 2].map((j) => clamp(j, 0, end)), x = near.map((j) => at[j]), out = {} as Eye & Mood;
    const views = near.map((j) => { const eye = this.eyeOf(STOPS[j]); return { ...STOPS[j], ...eye, distance: Math.log(eye.distance) }; });
    for (const k of VIEW) out[k] = glide(x, views.map((v) => v[k]), y);
    out.distance = Math.exp(out.distance);
    return out;
  }

  /** The words of a pinned part fade out before the next ones fade in. */
  private fade(y: number) {
    PINNED.forEach((scene, i) => {
      const part = this.tops.get(scene);
      if (!part?.pinned) return;
      const enter = i ? ease(0.2, 0.8, (y - part.top + part.lead) / part.lead) : 1, leave = i < PINNED.length - 1 ? ease(0.2, 0.8, (y - part.top - part.run) / part.tail) : 0;
      const shown = Math.round(enter * (1 - leave) * 1000) / 1000;
      if (shown === part.shown) return;
      part.shown = shown;
      part.pinned.style.opacity = `${shown}`;
      part.pinned.toggleAttribute("data-away", shown < 0.5);
    });
  }
  /** Keyboard users can reach words that have faded out, so the page goes to them. Returns where, or null if they can be seen. */
  find(el: Element) {
    for (const [scene, part] of this.tops) if (part.pinned?.contains(el) && part.shown < 0.99) return this.place(scene, 0.02);
    return null;
  }

  /* ---------- what people do ---------- */

  pickHome(id: number, race = true) {
    const car = this.drives.cars[id], { hospitals } = this.drives;
    this.facts.set({ home: { id, before: usualMinutes(this.drives, car[1]), after: usualMinutes(this.drives, car[2]), next: hospitals[car[0]].name, bus: this.drives.bus[id] } });
    if (race) this.race();
    this.tag();
  }
  /** Both cars leave the same home at the same time. */
  race() {
    const home = this.facts.now.home;
    if (!home) return;
    gsap.killTweensOf(this.act, "race");
    gsap.fromTo(this.act, { race: 0 }, { race: home.after + 0.6, duration: time((home.after + 0.6) * 0.42), delay: time(0.5), ease: "none" });
  }
  anotherHome() {
    const { cars } = this.drives, now = this.facts.now.home?.id;
    let id = now ?? 0;
    while (id === now) id = Math.floor(Math.random() * cars.length);
    this.pickHome(id);
  }

  /** The share of lost minutes each health center would give back. */
  shareOf(clinic: number) { return recovery(this.city, [this.metro], this.city.sites[clinic], { traffic: this.city.traffic }); }
  stillFar(clinic: number) { return stillOver(this.city, [this.metro], this.city.sites[clinic], RISK, { traffic: this.city.traffic }); }
  pickClinic(which: number) {
    const { act, world } = this, site = this.city.sites[which], change = this.facts.now.clinic !== null;
    if (this.facts.now.clinic === which) return;
    this.facts.set({ clinic: which });
    this.tag();
    gsap.killTweensOf(act, "heal,dawn");
    const grow = () => {
      if (world && this.clinicTimes) { world.streets.setClinic(this.clinicTimes, which); world.street.uHeal.value.set(site.x, site.y, 0); }
      sound.rise();
      gsap.fromTo(act, { heal: 0 }, { heal: FAR, duration: time(3.6), ease: "power2.in" });
      gsap.to(act, { dawn: this.shareOf(which), duration: time(3), ease: "power2.inOut" });
    };
    /* Take the old center away before the new street times go in. */
    if (change) gsap.to(act, { heal: 0, dawn: 0, duration: time(0.5), ease: "power2.out", onComplete: grow }); else grow();
  }

  /* ---------- the pointer ---------- */

  move(x: number, y: number, over: boolean) { Object.assign(this.pointer, { x, y, over: over && performance.now() - this.last.moved > 160 }); }

  click(x: number, y: number) {
    const spot = this.world?.under(x, y);
    if (!spot || this.facts.now.scene !== "home") return;
    let best = Infinity, id = 0;
    this.drives.cars.forEach(([, line], i) => { const d = Math.hypot(line[0] - spot.x, line[1] - spot.y); if (d < best) { best = d; id = i; } });
    sound.tick();
    this.pickHome(id);
  }

  private point(dt: number) {
    const { pointer, world, facts } = this, { scene } = facts.now;
    if (!world) return;
    const spot = pointer.over && scene === "home" ? world.under(pointer.x, pointer.y) : null;
    const sway = MOTION && pointer.x >= 0 ? 1 : 0, k = Math.min(1, dt * 2.5);
    world.sway.turn += (sway * (pointer.x / innerWidth - 0.5) * 7 - world.sway.turn) * k;
    world.sway.tilt += (sway * (pointer.y / innerHeight - 0.5) * 3 - world.sway.tilt) * k;
    const near = spot && world.streets.nearest(spot.x, spot.y, []), { traffic } = this.city;
    if (!spot || !near || !traffic) return facts.set({ under: "" });
    const was = Math.round(usual(traffic, near.minutes)), then = world.streets.nearest(spot.x, spot.y, [this.metro]), now = Math.round(usual(traffic, then?.minutes ?? near.minutes));
    facts.set({ under: now > was ? `${now} min to an emergency room, was ${was}` : `${now} min to an emergency room` });
  }

  /* ---------- names on the map ---------- */

  tag() {
    if (!this.labels || !this.city) return;
    const { scene, home, clinic } = this.facts.now, { hospitals } = this.drives, list: Tag[] = [];
    if (scene === "home" || scene === "fix") list.push({ id: "metro", x: 40, y: -60, up: 36, title: "MetroSouth Medical Center", note: "Closed September 2019", kind: "shut", rank: 9 });
    if (scene === "home" && home) {
      const [next, line] = this.drives.cars[home.id];
      list.push({ id: "home", x: line[0], y: line[1], title: "Home", kind: "home", rank: 10 }, { id: `h${next}`, ...hospitals[next], title: hospitals[next].name, note: "Next closest", rank: 8 });
    }
    if (scene === "fix") this.city.sites.slice(0, 5).forEach((s, i) => list.push({ id: `c${i}`, x: s.x, y: s.y, up: 20, title: s.name, note: clinic === i ? "Emergency center" : "", kind: clinic === i ? "clinic on" : "clinic", rank: clinic === i ? 12 : 10, pick: () => this.pickClinic(i) }));
    this.labels.set(list);
  }

  /* ---------- every frame ---------- */

  /** Whether any of the map can be seen behind the page. */
  private seen(y: number) {
    const from = this.tops.get("home"), to = this.tops.get("checks");
    return from !== undefined && to !== undefined && y + innerHeight > from.top - from.lead && y < to.top;
  }

  tick = (_: number, ms: number) => {
    const y = scrollY, line = y + innerHeight * 0.5, { facts, world } = this;
    /* While the page moves, whatever slides under a resting mouse is not being pointed at. */
    if (Math.abs(y - this.last.y) > 0.5) { this.last = { y, moved: performance.now() }; this.pointer.over = false; }
    this.fade(y);
    const scene = SCENES.findLast((s) => (this.tops.get(s)?.top ?? Infinity) <= line) ?? "hero";
    if (scene !== facts.now.scene) {
      facts.set({ scene });
      if (facts.now.ready) { if (scene === "home") this.race(); this.tag(); }
    }
    if (!facts.now.ready || !this.seen(y)) return;
    if (!this.begun) this.begin();
    const dt = Math.min(0.1, ms / 1000), goal = this.target(y), k = MOTION ? 1 - Math.exp(-dt * 8) : 1;
    for (const key of VIEW) this.eye[key] = key === "distance" ? Math.exp(mix(Math.log(this.eye.distance), Math.log(goal.distance), k)) : mix(this.eye[key], goal[key], k);
    for (const side of ["right", "foot"] as const) { const el = this.shade[side]; if (el) el.style.opacity = clamp(this.eye[side], 0.001, 0.999).toFixed(3); }
    if (!world || document.hidden) return;
    world.watch(ms);
    this.point(dt);
    this.paint(world, dt);
    world.draw();
    const words = [...document.querySelectorAll(".top [data-words]"), ...(this.tops.get(scene)?.el.querySelectorAll("[data-words]") ?? [])];
    this.labels?.place(world, words.map((el) => el.getBoundingClientRect()), 450);
  };

  private paint(world: World, dt: number) {
    const { act, eye, facts, mark, runs } = this, { home } = facts.now, u = world.street;
    Object.assign(world.eye, { x: eye.x, y: eye.y, distance: eye.distance, turn: eye.turn, tilt: eye.tilt, shift: eye.shift, lift: eye.lift });
    if (MOTION) shared.uTime.value += dt;
    shared.uNight.value = 1 - eye.fix * act.dawn * 0.14;
    shared.uRise.value = act.rise;
    world.moving = act.rise < FAR * 1.4;
    u.uLoss.value = eye.loss;
    u.uLossFront.value = act.front;
    u.uHeal.value.z = act.heal * eye.fix - 500;
    if (mark) mark.group.visible = eye.distance < 9000 && act.rise > 200;
    if (!runs || !home) return;
    for (const [i, r] of [runs.open, runs.closed].entries()) {
      r.uniforms.uFlow.value = 0;
      r.uniforms.uPicked.value = eye.pair;
      r.uniforms.uPick.value = home.id;
      r.uniforms.uPickMinute.value = act.race;
      r.mesh.visible = eye.pair > 0.01;
      const car = this.pair[i], at = placeAt(this.drives, lineFor(this.drives.cars[home.id], i ? "closed" : "open"), act.race);
      car.visible = eye.pair > 0.3;
      car.position.set(at.x, world.heightAt(at.x, at.y) + 8, -at.y);
      car.rotation.y = at.angle;
      car.scale.setScalar((eye.distance * 0.0065) * ease(0.3, 1, eye.pair));
    }
  }

  resize() {
    this.measure();
    /* A new size empties the picture, so it is drawn again right away. */
    if (this.world?.resize(innerWidth, innerHeight) && this.begun) this.world.draw();
  }
}
