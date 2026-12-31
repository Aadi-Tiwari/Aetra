/* Runs the city behind the page. The scroll position picks the view, and what the visitor does changes it. */

import * as THREE from "three";
import { arrivedBy, type DrivesFile, lineFor, placeAt, usualMinutes } from "../shared/drives.ts";
import { gsap } from "../shared/gsap.ts";
import { binary, json, loadCity, loadClinics, loadSpot, loadSurfaces } from "../shared/load.ts";
import { type City, type Outcome, recovery, RISK, stillOver, usual } from "../shared/model.ts";
import { MOTION } from "../shared/motion.ts";
import { clamp, ease, glide, mix, whole } from "../shared/numbers.ts";
import { sound } from "../shared/sound.ts";
import { Store } from "../shared/store.ts";
import { Fleet } from "../world/fleet.ts";
import { Cars } from "../world/parked.ts";
import { Labels, type Tag } from "../world/Labels.ts";
import { type Landmark, landmark, loadLandmark } from "../world/landmark.ts";
import { Routes } from "../world/routes.ts";
import { shared } from "../world/shared.ts";
import { Trail } from "../world/trail.ts";
import { type Eye, World } from "../world/World.ts";
import { CARE_STEPS, type Framing, LAST_MINUTE, type Mood, PINNED, SCENES, type SceneName, type Stop, STOPS } from "./shots.ts";
import { loadBlueIsland } from "./useBlueIsland.ts";

export interface Home { id: number; before: number; after: number; next: string; /** Minutes by bus and train, open and closed. */ bus: [number | null, number | null] }
export interface Facts {
  /** 0 to 1 while loading. */
  loaded: number; ready: boolean; flat: boolean; failed: boolean;
  scene: SceneName; dark: boolean; /** The header is over a part with its own ground. */ solid: boolean; closed: boolean;
  home: Home | null; /** Which kind of patient is on screen. */ step: number; minute: number; plan: "open" | "closed";
  /** Which of the state report's eight drives is on the map. */
  route: number; guessed: boolean;
  tower: number | null; clinic: number | null;
  /** What the street under the pointer says. */
  under: string;
}

const FIRST_HOME = 197, NONE = -9, FAR = 17000;
const VIEW = ["x", "y", "distance", "turn", "tilt", "shift", "lift", "night", "loss", "flow", "pair", "cars", "fix", "route", "left", "right", "top", "foot", "sky"] as const satisfies (keyof (Eye & Mood))[];
/** What closing and opening move. The race and the clinic keep their own time. */
const CLOSING = "hold,shut,night,loss,front,wave,rise";
const BLUE = new THREE.Color("#1f7bff"), RED = new THREE.Color("#ff3b2a"), PALE = new THREE.Color("#5a7fa8");
const narrow = () => innerWidth <= 820;
/** How far down the first part the hospital closes by itself. */
const CLOSES = 0.42;
const time = (seconds: number) => (MOTION ? seconds : 0);

/** A part of the page. `lead` and `tail` are the stretches where its words fade in and out, set in the styles as scroll margins. */
interface Part { top: number; run: number; lead: number; tail: number; el: HTMLElement; pinned: HTMLElement | null; shown: number }

export class Show {
  facts = new Store<Facts>({
    loaded: 0, ready: false, flat: false, failed: false, scene: "hero", dark: false, solid: false, closed: false,
    home: null, step: 0, minute: 0, plan: "closed", route: 0, guessed: false, tower: null, clinic: null, under: "",
  });
  world: World | null = null;
  city!: City;
  metro = 0;
  result!: Outcome;
  drives!: DrivesFile;
  private peek: SceneName | null = null;
  /** Values that people's actions move, kept apart from the ones the scroll moves. */
  act = { hold: 0, shut: 0, night: 0, loss: 0, front: 0, wave: 0, race: 0, heal: 0, dawn: 0, rise: 0, route: 0, grow: 1 };
  /** Minutes on the clock, as fine as the scroll. */
  minute = 0;
  private eye: Eye & Mood = { ...STOPS[0], ...(STOPS[0].eye as Eye), night: 0, loss: 0 };
  private stop = 0;
  private started = false;
  private tops = new Map<SceneName, Part>();
  private shade: Partial<Record<"left" | "right" | "top" | "foot", HTMLElement>> = {};
  private canvas: HTMLCanvasElement | null = null;
  private labels: Labels | null = null;
  private mark: Landmark | null = null;
  private fleet: Fleet | null = null;
  private cars: Cars | null = null;
  private runs: Record<"open" | "closed", Routes> | null = null;
  private pair: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private trail: Trail | null = null;
  private clinicTimes: ArrayBuffer | null = null;
  private pointer = { x: -1, y: -1, over: false, strength: 0 };
  private spot = { x: 0, y: 0 };
  private last = { y: 0, moved: 0 };
  /** Where the page was when the hospital was opened again. It closes by itself only further on. */
  private reopened = 0;
  private carsKey = "";
  private plan: "open" | "closed" = "closed";
  private slow = 0;
  private counted = 0;

  /** Loads the numbers, and the 3D world if there is a canvas to draw it on. */
  async open(canvas: HTMLCanvasElement | null, tags: HTMLElement, shade: HTMLElement, quality: number) {
    let done = 0;
    const step = <T>(v: T) => { this.facts.set({ loaded: Math.min(1, ++done / (canvas ? 16 : 2)) }); return v; };
    if (canvas) this.world = new World(canvas, quality);
    this.canvas = canvas;
    for (const el of shade.children) if (el instanceof HTMLElement) this.shade[el.className as "left"] = el;
    this.labels = new Labels(tags);
    const [blue, drives] = await Promise.all([loadBlueIsland().then(step), json<DrivesFile>("drives.json").then(step)]);
    Object.assign(this, { city: blue.city, metro: blue.metro, result: blue.result, drives });
    this.pickHome(FIRST_HOME, false);
    if (this.world) await this.build(this.world, step);
    this.measure();
    this.facts.set({ ready: true, flat: !this.world, loaded: 1 });
  }

  private async build(world: World, step: (v?: unknown) => unknown) {
    const { drives } = this, sharp = world.quality > 0.6, [data, surfaces, parked, spot] = await Promise.all([loadCity("chicago", () => step(), sharp), loadSurfaces(sharp), binary("chicago/parked.bin"), loadSpot("chicago", "metrosouth-clear", sharp).then((image) => { step(); return image; })]);
    step();
    world.dress(surfaces);
    world.show(data, (x, y, flag) => Math.hypot(x - 64, y + 51) < 40 && flag > 0);
    world.lay(spot, 0, 0);
    const mark = this.mark = await loadLandmark(world.heightAt);
    step();
    const made = (plan: "open" | "closed", tone: string) => new Routes(drives, plan, world.heightAt, tone, world.street.uPixel, world.street.uFar);
    this.runs = { open: made("open", "#0a63d8"), closed: made("closed", "#ff3b2a") };
    this.cars = new Cars(parked, mark.cars, drives, world.heightAt);
    this.fleet = new Fleet(drives, mark.car, world.heightAt);
    this.fleet.mesh.visible = false;
    this.pair = [BLUE, RED].map((c) => { const m = new THREE.Mesh(mark.car, new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(1.6) })); m.visible = false; m.renderOrder = 10; return m; });
    world.scene.add(mark.group, this.cars.group, this.runs.open.mesh, this.runs.closed.mesh, this.fleet.mesh, ...this.pair);
    world.street.uNow.value.set(this.metro, NONE, NONE);
    world.street.uFocus.value = this.metro;
    shared.uRise.value = 0;
    void loadClinics("chicago").then((times) => { this.clinicTimes = times; if (this.facts.now.clinic !== null) world.streets.setClinic(times, this.facts.now.clinic); });
    this.showRoute(0, false);
    this.warm(world);
  }

  /** Draws everything once behind the loading screen, so nothing has to be prepared halfway down the page. */
  private warm(world: World) {
    const hidden: THREE.Object3D[] = [];
    this.fleet?.place("closed", 0, this.carSize(), RED);
    world.scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    if (this.fleet) hidden.push(this.fleet.mesh);
    Object.assign(world.eye, this.eyeOf(STOPS[0]));
    world.draw();
    for (const o of hidden) o.visible = false;
  }

  /** Streets draw outward from the hospital, then the buildings come up. */
  begin(late = false) {
    this.started = true;
    if (late || !MOTION) { this.act.rise = FAR * 2; return; }
    gsap.fromTo(this.act, { rise: 0 }, { rise: FAR * 2, duration: 5.2, ease: "power2.in" });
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

  /** Looks at another part of the page without scrolling there, for the menu. */
  peekAt(scene: SceneName | null) { this.peek = scene; }

  /** Fits the camera to a set of places on the map. */
  private fit(points: [number, number][], tilt: number, turn: number, side: number): Eye {
    const w = this.world, aspect = w ? w.width / w.height : innerWidth / innerHeight, phone = narrow();
    const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]), low = Math.min, high = Math.max;
    const wide = high(...xs) - low(...xs), tall = high(...ys) - low(...ys), view = 2 * Math.tan(THREE.MathUtils.degToRad(15));
    const distance = high(1500, (tall * Math.sin(THREE.MathUtils.degToRad(tilt))) / (view * (phone ? 0.36 : 0.62)), wide / (view * aspect * (phone ? 0.72 : 0.4)));
    return { x: (high(...xs) + low(...xs)) / 2, y: (high(...ys) + low(...ys)) / 2, distance, turn, tilt, shift: phone ? 0 : side, lift: phone ? 0.22 : 0 };
  }
  private framing(kind: Framing): Eye {
    if (kind === "route") return this.fit([[0, 0], ...this.city.routes[this.facts.now.route].line], 48, this.facts.now.route === 0 ? -14 : 0, 0.18);
    const car = this.drives.cars[this.facts.now.home?.id ?? FIRST_HOME], points: [number, number][] = [];
    for (const line of [car[1], car[2]]) for (let i = 0; i < line.length; i += 3) points.push([line[i], line[i + 1]]);
    return this.fit(points, 46, -6, -0.21);
  }
  private eyeOf({ eye, phone }: Stop): Eye {
    if (typeof eye === "string") return this.framing(eye);
    if (!narrow()) return eye;
    /* On a phone the words sit under the picture. */
    const near = eye.distance < 1500;
    return phone ?? { ...eye, distance: eye.distance * (near ? 1.2 : 1.45), shift: 0, lift: near ? 0.16 : 0.2 };
  }

  /** The view for a scroll position. It passes through the stops without slowing down, and rests only where two of them are the same. */
  private target(y: number): Eye & Mood {
    const at = STOPS.map((s) => this.place(s.scene, s.at)), end = STOPS.length - 1;
    let i = 0;
    while (i < end - 1 && at[i + 1] <= y) i++;
    if (!MOTION) {
      /* With motion reduced the view changes from one stop to the next, with a short fade. */
      const stop = y < (at[i] + at[i + 1]) / 2 ? i : i + 1;
      if (stop !== this.stop && !this.covered(y)) this.canvas?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: "ease-out" });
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

  /** Holding the button puts the hospital's floors out one by one. */
  hold(down: boolean) {
    if (this.facts.now.closed) return;
    gsap.killTweensOf(this.act, "hold");
    if (down) gsap.to(this.act, { hold: 1, duration: (1 - this.act.hold) * 1.7, ease: "none", onUpdate: () => sound.hold(this.act.hold), onComplete: () => this.close() });
    else gsap.to(this.act, { hold: 0, duration: 0.4, ease: "power2.out", onUpdate: () => sound.hold(this.act.hold) });
  }

  /** `pace` below 1 closes it faster, for people who are already scrolling on. */
  close(pace = 1) {
    if (this.facts.now.closed) return;
    const { act } = this, s = pace;
    this.facts.set({ closed: true });
    sound.hold(0);
    sound.thump();
    gsap.killTweensOf(act, CLOSING);
    if (act.rise < FAR * 2) act.rise = FAR * 2;
    gsap.to(act, { shut: 1, duration: time((1 - act.hold) * 1.4 * s) });
    gsap.to(act, { hold: 0, duration: time(1.2), ease: "power3.out" });
    gsap.to(act, { night: 1, duration: time(2.4 * s), ease: "power2.inOut" });
    gsap.to(act, { loss: 1, duration: time(0.5), delay: time(0.3 * s) });
    gsap.fromTo(act, { front: 0 }, { front: FAR, duration: time(5.5 * s), delay: time(0.3 * s), ease: "power2.in" });
    gsap.fromTo(act, { wave: 0 }, { wave: 1, duration: time(3.4 * s), ease: "power1.out" });
    this.tag();
  }
  reopen() {
    const { act } = this;
    this.reopened = this.progress("hero");
    this.facts.set({ closed: false });
    sound.rise();
    gsap.killTweensOf(act, CLOSING);
    act.wave = 0;
    gsap.to(act, { shut: 0, night: 0, loss: 0, hold: 0, duration: time(1.4), ease: "power2.inOut", onComplete: () => { act.front = 0; } });
    this.tag();
  }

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

  setPlan(plan: "open" | "closed") { this.facts.set({ plan }); }

  showRoute(which: number, draw = true) {
    this.facts.set({ route: which });
    this.tag();
    if (!this.world) return;
    if (this.trail) { this.world.scene.remove(this.trail.mesh); this.trail.dispose(); }
    this.trail = new Trail(this.city.routes[which].line, this.world.heightAt, "#ff3b2a", this.world.street.uPixel, 5);
    this.world.scene.add(this.trail.mesh);
    gsap.killTweensOf(this.act, "route");
    if (draw) gsap.fromTo(this.act, { route: 0 }, { route: 1, duration: time(1.5), ease: "power2.inOut" }); else this.act.route = 1;
  }
  check() { this.facts.set({ guessed: true }); this.showRoute(this.facts.now.route); this.tag(); }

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

  lookAt(tower: number | null) { this.facts.set({ tower }); this.carsKey = ""; this.tag(); }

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
    const { pointer, world, facts } = this, { scene, closed } = facts.now;
    if (!world) return;
    const use = pointer.over && !this.peek && (scene === "hero" || scene === "home"), spot = use ? world.under(pointer.x, pointer.y) : null;
    pointer.strength += ((spot && scene === "hero" ? 1 : 0) - pointer.strength) * Math.min(1, dt * 5);
    if (spot) { const k = Math.min(1, dt * 9); this.spot.x += (spot.x - this.spot.x) * k; this.spot.y += (spot.y - this.spot.y) * k; }
    shared.uPoint.value.set(this.spot.x, this.spot.y, pointer.strength, Math.max(60, this.eye.distance * 0.13));
    const sway = MOTION && pointer.x >= 0 ? 1 : 0, k = Math.min(1, dt * 2.5);
    world.sway.turn += (sway * (pointer.x / innerWidth - 0.5) * 7 - world.sway.turn) * k;
    world.sway.tilt += (sway * (pointer.y / innerHeight - 0.5) * 3 - world.sway.tilt) * k;
    const near = spot && world.streets.nearest(spot.x, spot.y, []), { traffic } = this.city;
    if (!spot || !near || !traffic) return facts.set({ under: "" });
    const was = Math.round(usual(traffic, near.minutes)), then = world.streets.nearest(spot.x, spot.y, [this.metro]), now = Math.round(usual(traffic, then?.minutes ?? near.minutes));
    facts.set({ under: closed && now > was ? `${now} min to an emergency room, was ${was}` : `${closed ? now : was} min to an emergency room` });
  }

  /* ---------- names on the map ---------- */

  tag() {
    if (!this.labels || !this.city) return;
    const { scene, closed, home, route, clinic, guessed, tower } = this.facts.now, { hospitals } = this.drives, list: Tag[] = [];
    const metro: Tag = { id: "metro", x: 40, y: -60, up: 36, title: "MetroSouth Medical Center", note: closed ? "Closed September 2019" : "Blue Island, Illinois", kind: closed ? "shut" : "", rank: 9 };
    if (scene === "hero" || scene === "home" || scene === "guess" || scene === "fix" || scene === "clock") list.push(metro);
    if (scene === "home" && home) {
      const [next, line] = this.drives.cars[home.id];
      list.push({ id: "home", x: line[0], y: line[1], title: "Home", kind: "home", rank: 10 }, { id: `h${next}`, ...hospitals[next], title: hospitals[next].name, note: "Next closest", rank: 8 });
    }
    if (scene === "clock") hospitals.forEach((h, i) => { if (i) list.push({ id: `h${i}`, x: h.x, y: h.y, title: h.name, rank: 7 }); });
    if (scene === "next" && this.fleet) for (const t of this.fleet.towers("closed", LAST_MINUTE + 5)) {
      const { name } = hospitals[t.hospital], people = this.result.next.find((n) => n.name === name)?.people ?? 0;
      list.push({ id: `h${t.hospital}`, x: t.x, y: t.y, up: Fleet.height(t.cars, this.carSize()) + 160, title: name, note: `${whole(people)} people`, kind: tower === t.hospital ? "on" : "", rank: 8 });
    }
    if (scene === "guess") { const r = this.city.routes[route], [x, y] = r.line[r.line.length - 1]; list.push({ id: `r${route}`, x, y, title: r.name, note: guessed && this.city.traffic ? `${r.state_minutes} min in the report, ${Math.round(usual(this.city.traffic, r.clear_minutes))} in usual traffic` : `${r.state_minutes} min in the report`, rank: 10 }); }
    if (scene === "fix") this.city.sites.slice(0, 5).forEach((s, i) => list.push({ id: `c${i}`, x: s.x, y: s.y, up: 20, title: s.name, note: clinic === i ? "Emergency center" : "", kind: clinic === i ? "clinic on" : "clinic", rank: clinic === i ? 12 : 10, pick: () => this.pickClinic(i) }));
    this.labels.set(list);
  }

  /* ---------- every frame ---------- */

  private carSize() { return narrow() ? 92 : 78; }

  /** Whether any of the city can be seen behind the page. */
  private covered(y: number) {
    const from = this.tops.get("hearing"), to = this.tops.get("end");
    return !this.peek && from !== undefined && to !== undefined && y >= from.top && y + innerHeight <= to.top;
  }

  tick = (_: number, ms: number) => {
    if (!this.facts.now.ready) return;
    const y = scrollY, line = y + innerHeight * 0.5, { act, facts, world } = this;
    /* While the page moves, whatever slides under a resting mouse is not being pointed at. */
    if (Math.abs(y - this.last.y) > 0.5) { this.last = { y, moved: performance.now() }; this.pointer.over = false; }
    this.fade(y);
    const scene = SCENES.findLast((s) => (this.tops.get(s)?.top ?? Infinity) <= line) ?? "hero", { closed } = facts.now;
    if (scene !== facts.now.scene) {
      facts.set({ scene });
      if (scene === "home") this.race();
      this.tag();
    }
    /* Nobody has to hold the button: scrolling on closes the hospital too. */
    const down = this.progress("hero");
    if (down < 0.2) this.reopened = 0;
    if (!closed && this.started && (down > Math.max(CLOSES, this.reopened && this.reopened + 0.25) || (scene !== "hero" && y > innerHeight * 0.5))) this.close(scene === "hero" ? 0.5 : 0.35);
    this.minute = clamp((this.progress("clock") - 0.08) / 0.84) * LAST_MINUTE;
    facts.set({ minute: Math.round(this.minute), step: Math.min(CARE_STEPS - 1, Math.floor(this.progress("care") * CARE_STEPS)) });
    const dt = Math.min(0.1, ms / 1000), goal = this.target(this.peek ? this.place(this.peek, this.peek === "hero" ? 0 : 0.5) : y), k = MOTION ? 1 - Math.exp(-dt * 8) : 1;
    for (const key of VIEW) this.eye[key] = key === "distance" ? Math.exp(mix(Math.log(this.eye.distance), Math.log(goal.distance), k)) : mix(this.eye[key], goal[key], k);
    const { eye } = this, night = act.night * eye.night * (1 - eye.fix * act.dawn * 0.14);
    facts.set({ dark: this.covered(y) ? scene === "checks" : night > 0.5, solid: y + 60 > this.place("hearing") && y + 60 < this.place("end") });
    sound.mood(night);
    /* The headline starts in a clear sky. It needs the backdrop at night, and once the city is behind it. */
    const ends = narrow() ? 0 : eye.sky * Math.max(act.night, ease(0.25, 0.5, down));
    for (const [side, deep] of [["left", eye.left], ["right", eye.right], ["top", Math.max(ends, eye.top)], ["foot", Math.max(ends, narrow() ? eye.foot : 0)]] as const) { const el = this.shade[side]; if (el) el.style.opacity = clamp(deep, 0.001, 0.999).toFixed(3); }
    if (!world || document.hidden || this.covered(y)) return;
    this.watchSpeed(ms);
    this.point(dt);
    this.paint(world, night, y, dt);
    world.draw();
    const words = [...document.querySelectorAll(".top [data-words]"), ...(this.tops.get(scene)?.el.querySelectorAll("[data-words]") ?? [])];
    this.labels?.place(world, this.peek ? [] : words.map((el) => el.getBoundingClientRect()), 450);
  };

  private paint(world: World, night: number, y: number, dt: number) {
    const { act, eye, facts, mark, runs, fleet } = this, { closed, home, plan } = facts.now, u = world.street;
    const { hold } = act;
    Object.assign(world.eye, { x: eye.x, y: eye.y, distance: eye.distance * (1 - 0.16 * hold), turn: eye.turn, tilt: eye.tilt, shift: eye.shift, lift: eye.lift });
    if (MOTION) shared.uTime.value += dt;
    shared.uNight.value = night;
    shared.uRise.value = act.rise;
    shared.uWave.value.set(0, 0, act.wave * 9000, act.wave > 0 && act.wave < 1 ? (1 - act.wave) ** 1.5 : 0);
    landmark.uShut.value = Math.max(hold, act.shut);
    world.moving = act.rise < FAR * 1.4 || (act.wave > 0 && act.wave < 0.7) || (this.pointer.strength > 0.02 && eye.distance < 1500) || (eye.distance < 1500 && !closed);
    u.uLoss.value = act.loss * eye.loss;
    u.uLossFront.value = act.front;
    u.uHeal.value.z = act.heal * eye.fix - 500;
    if (this.cars) { this.cars.group.visible = act.rise > 200; if (act.rise > 200) this.cars.move(eye.distance, !closed && act.shut < 0.5, !MOTION); }
    if (mark) { mark.group.visible = eye.distance < 9000 && act.rise > 200; this.ambulance(mark, world); }
    if (runs) {
      const { open, closed: lost } = runs, shown = act.rise > FAR ? 1 : 0;
      open.uniforms.uFlow.value = eye.flow * (1 - act.loss) * shown;
      lost.uniforms.uFlow.value = eye.flow * act.loss * shown * ease(2000, 9000, act.front);
      for (const [i, r] of [open, lost].entries()) {
        r.uniforms.uPicked.value = eye.pair;
        if (home) r.uniforms.uPick.value = home.id;
        r.uniforms.uPickMinute.value = act.race;
        r.mesh.visible = r.uniforms.uFlow.value > 0.01 || eye.pair > 0.01;
        const car = this.pair[i];
        car.visible = eye.pair > 0.3 && home !== null;
        if (!home) continue;
        const at = placeAt(this.drives, lineFor(this.drives.cars[home.id], i ? "closed" : "open"), act.race);
        car.position.set(at.x, world.heightAt(at.x, at.y) + 8, -at.y);
        car.rotation.y = at.angle;
        car.scale.setScalar((eye.distance * 0.0065) * ease(0.3, 1, eye.pair));
      }
    }
    if (this.trail) { this.trail.drawn.value = act.route; this.trail.fade.value = eye.route; this.trail.mesh.visible = eye.route > 0.01; }
    if (fleet) {
      /* After the clock, the last cars land on their piles. From there on it is always the closed hospital's piles. */
      const after = clamp((y - this.place("clock", 1)) / (innerHeight * 0.6)), show = after >= 1 ? "closed" : plan, m = this.minute + 5 * after;
      if (show !== this.plan) { this.plan = show; if (after > 0) gsap.fromTo(act, { grow: 0 }, { grow: 1, duration: time(0.6), ease: "power2.out" }); }
      const size = this.carSize() * ease(0.15, 1, eye.cars) * act.grow, key = `${show}:${m.toFixed(3)}:${size.toFixed(1)}:${facts.now.tower}`;
      if (key !== this.carsKey) { this.carsKey = key; fleet.place(show, m, size, show === "open" ? BLUE : RED, facts.now.scene === "next" ? facts.now.tower : null, PALE); }
    }
  }

  /** The ambulance pulls up to the emergency entrance, waits and leaves. After the closure it drives past without stopping. */
  private ambulance({ group, ambulance }: Landmark, world: World) {
    const t = shared.uTime.value % 17, inn = ease(0, 1, clamp(t / 4)), out = clamp((t - 11) / 4) ** 2, open = this.act.shut < 0.5;
    ambulance.visible = open || (MOTION && t < 14);
    if (open) ambulance.position.set(MOTION ? mix(-230, -61, inn) + 250 * out : -61, 0, 15 + 10 * (1 - inn) + 10 * Math.min(1, out * 4));
    else ambulance.position.set(mix(-110, 110, t / 14), 0, 13);
    /* It rides on the road, which is not as flat as the hospital's floor. */
    const at = group.localToWorld(ambulance.position.clone());
    ambulance.position.y = world.heightAt(at.x, -at.z) - group.position.y + 0.12;
  }

  /** If the first seconds are slow, draw less. */
  private watchSpeed(ms: number) {
    if (ms > 400 || !this.world) return;
    this.slow += ms;
    if (++this.counted < 60) return;
    if (this.slow / this.counted > 30) this.world.simplify();
    this.slow = this.counted = 0;
  }

  /** Cars that have arrived by a minute, for the words beside the map. */
  arrived(plan: "open" | "closed", minute: number) { return arrivedBy(this.drives, plan, minute); }

  resize() {
    this.measure();
    /* A new size empties the picture, so it is drawn again right away. */
    if (this.world?.resize(innerWidth, innerHeight) && this.started) this.world.draw();
  }
}
