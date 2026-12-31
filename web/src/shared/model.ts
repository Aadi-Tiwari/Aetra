/* All the numbers on the site come from here. No drawing code, so it can be tested alone. */

const NAMES = ["id", "people", "x", "y", "t1", "t2", "t3", "t4", "h1", "h2", "h3", "h4", "town", "area", "households", "noCar", "uninsured"] as const;

/** A census tract with its four closest hospitals (h) and the empty-road minutes to each (t). */
export interface Tract {
  id: string; people: number; x: number; y: number;
  t1: number; t2: number; t3: number; t4: number; h1: number; h2: number; h3: number; h4: number;
  town: string; area: string; households: number; noCar: number | null; uninsured: number | null;
}
export interface Hospital { id: string; name: string; x: number; y: number; inside: boolean }
export interface Site { id: string; name: string; x: number; y: number; minutes: (number | null)[] }
export interface Route { to: string; name: string; state_minutes: number; clear_minutes: number; line: [number, number][] }
export interface Traffic { start: number; slope: number; trips: number; error: number; within3: number }
export interface Meta {
  key: string; half: number; core: number; unit: number;
  hospitals: Hospital[]; tracts: unknown[][]; labels: { name: string; x: number; y: number }[];
  counts: { roads: number }; sites: Site[]; routes: Route[]; traffic: Traffic | null;
}
export type City = Omit<Meta, "tracts"> & { tracts: Tract[] };

export function openCity(meta: Meta): City {
  return { ...meta, tracts: meta.tracts.map((row) => Object.fromEntries(NAMES.map((n, i) => [n, row[i]])) as unknown as Tract) };
}

export const indexOf = (city: Pick<City, "hospitals">, id: string) => city.hospitals.findIndex((h) => h.id === id);

/** Each place lists its four closest hospitals, so with up to three closed the next open one is known. */
export const MOST_CLOSED = 3;
export type Closest = Pick<Tract, "t1" | "t2" | "t3" | "t4" | "h1" | "h2" | "h3" | "h4">;
export function closest(tract: Closest, closed: number[]): [number, number] {
  if (!closed.includes(tract.h1)) return [tract.h1, tract.t1];
  if (!closed.includes(tract.h2)) return [tract.h2, tract.t2];
  if (!closed.includes(tract.h3)) return [tract.h3, tract.t3];
  return [tract.h4, tract.t4];
}

/** Turns empty-road minutes into usual-traffic minutes. */
export const usual = (traffic: Pick<Traffic, "start" | "slope">, minutes: number) => traffic.start + traffic.slope * minutes;

function mean<T>(rows: T[], value: (r: T) => number, weight: (r: T) => number) {
  let total = 0, sum = 0;
  for (const r of rows) { const w = weight(r); total += w; sum += w * value(r); }
  return total ? sum / total : 0;
}

export interface Group { name: string; people: number; share: number; added: number }
export type Row = Tract & { owner: number; next: number; before: number; after: number; added: number };

function group(rows: Row[], key: (r: Row) => string, all: number): Group[] {
  const map = new Map<string, { people: number; minutes: number }>();
  for (const r of rows) {
    const k = key(r), g = map.get(k) ?? { people: 0, minutes: 0 };
    g.people += r.people;
    g.minutes += r.people * r.added;
    map.set(k, g);
  }
  return [...map].map(([name, g]) => ({ name, people: g.people, share: g.people / all, added: g.minutes / g.people }));
}

export function placeName(t: Pick<Tract, "area" | "town">) {
  if (t.area && t.town && t.area !== t.town) return `${t.area}, ${t.town}`;
  return t.town || t.area || "Unnamed area";
}

export interface Options { gone?: number[]; traffic?: Pick<Traffic, "start" | "slope"> | null }

/** What changes when `closed` shut, compared with `gone` (hospitals already closed before that). */
export function outcome(city: City, closed: number[], { gone = [], traffic = null }: Options = {}) {
  if (closed.length + gone.length > MOST_CLOSED) throw new Error("The data covers three closed hospitals at once.");
  const all = [...gone, ...closed];
  const minutes = (m: number) => (traffic ? usual(traffic, m) : m);
  const rows: Row[] = [];
  for (const t of city.tracts) {
    const [owner, before] = closest(t, gone);
    if (!closed.includes(owner) || before == null) continue;
    const [next, after] = closest(t, all);
    if (after == null) continue;
    rows.push({ ...t, owner, next, before: minutes(before), after: minutes(after), added: minutes(after) - minutes(before) });
  }
  const people = rows.reduce((s, r) => s + r.people, 0);
  const homes = rows.filter((r) => r.households && r.noCar != null);
  const insured = rows.filter((r) => r.uninsured != null);
  return {
    rows, people,
    over: (m: number) => rows.filter((r) => r.added >= m).reduce((s, r) => s + r.people, 0),
    before: mean(rows, (r) => r.before, (r) => r.people),
    after: mean(rows, (r) => r.after, (r) => r.people),
    added: mean(rows, (r) => r.added, (r) => r.people),
    most: rows.reduce((m, r) => Math.max(m, r.added), 0),
    next: group(rows, (r) => city.hospitals[r.next].name, people).sort((a, b) => b.people - a.people),
    towns: group(rows, placeName, people).sort((a, b) => b.added - a.added),
    households: homes.reduce((s, r) => s + r.households, 0),
    noCar: homes.reduce((s, r) => s + r.households * (r.noCar ?? 0), 0),
    uninsured: mean(insured, (r) => r.uninsured ?? 0, (r) => r.people),
  };
}
export type Outcome = ReturnType<typeof outcome>;

/** The share of lost minutes that would come back if emergency care opened at an existing clinic. */
export function recovery(city: City, closed: number[], site: Site, { gone = [], traffic = null }: Options = {}) {
  const slope = traffic ? traffic.slope : 1;
  let lost = 0, back = 0;
  city.tracts.forEach((t, i) => {
    const [owner, before] = closest(t, gone);
    if (!closed.includes(owner)) return;
    const [, after] = closest(t, [...gone, ...closed]);
    const here = site.minutes[i] ?? Infinity;
    lost += t.people * (after - before) * slope;
    back += t.people * (after - Math.max(before, Math.min(after, here))) * slope;
  });
  return lost ? back / lost : 0;
}

/** Hospitals inside the view, with how many people have each one as their closest. */
export function hospitalsInView(city: City, gone: number[] = []) {
  const people = new Map<number, number>();
  for (const t of city.tracts) {
    const [owner] = closest(t, gone);
    people.set(owner, (people.get(owner) ?? 0) + t.people);
  }
  return city.hospitals
    .map((h, index) => ({ ...h, index, people: people.get(index) ?? 0 }))
    .filter((h) => h.inside && !gone.includes(h.index))
    .sort((a, b) => b.people - a.people);
}
