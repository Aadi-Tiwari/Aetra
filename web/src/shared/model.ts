/* All the numbers on the site come from here. No drawing code, so it can be tested alone. */

const NAMES = ["id", "people", "x", "y", "t1", "t2", "t3", "t4", "h1", "h2", "h3", "h4", "town", "area", "households", "noCar", "uninsured", "heart", "stroke", "asthma", "noRide"] as const;

/** A census tract with its four closest hospitals (h) and the empty-road minutes to each (t). */
export interface Tract {
  id: string; people: number; x: number; y: number;
  t1: number; t2: number; t3: number; t4: number; h1: number; h2: number; h3: number; h4: number;
  town: string; area: string; households: number; noCar: number | null; uninsured: number | null;
  /** Adults with heart disease, who have had a stroke, with asthma, and with no reliable ride. CDC estimates. */
  heart: number | null; stroke: number | null; asthma: number | null; noRide: number | null;
}
export interface Hospital {
  id: string; name: string; x: number; y: number; inside: boolean;
  /** The id of the hospital that this one is a department of. */
  of?: string;
}
export interface Site { id: string; name: string; x: number; y: number; minutes: (number | null)[] }
export interface Route { to: string; name: string; state_minutes: number; clear_minutes: number; line: [number, number][] }
export interface Traffic { start: number; slope: number; trips: number; error: number; within3: number }
export interface Meta {
  key: string; half: number; core: number; unit: number;
  /** The area its streets cover. */
  county: string;
  hospitals: Hospital[]; tracts: unknown[][]; labels: { name: string; x: number; y: number }[];
  counts: { roads: number };
  /** Only around Chicago. */
  sites?: Site[]; routes?: Route[]; traffic?: Traffic | null;
}
export type City = Omit<Meta, "tracts" | "sites" | "routes" | "traffic"> & { tracts: Tract[]; sites: Site[]; routes: Route[]; traffic: Traffic | null };

export function openCity(meta: Meta): City {
  return { ...meta, sites: meta.sites ?? [], routes: meta.routes ?? [], traffic: meta.traffic ?? null, tracts: meta.tracts.map((row) => Object.fromEntries(NAMES.map((n, i) => [n, row[i]])) as unknown as Tract) };
}

/** "A", "A and B" or "A, B and C". */
export function namesOf(city: Pick<City, "hospitals">, list: number[]) {
  const names = list.map((i) => city.hospitals[i].name);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
}

export const indexOf = (city: Pick<City, "hospitals">, id: string) => city.hospitals.findIndex((h) => h.id === id);

/** A hospital and its departments at other addresses, which close with it. */
export const withParts = (city: Pick<City, "hospitals">, index: number) => [index, ...city.hospitals.flatMap((h, i) => (h.of && h.of === city.hospitals[index]?.id ? [i] : []))];

/** Minutes added to the drive from which a national study found more heart attack deaths (Shen and Hsia, 2016). */
export const RISK = 10;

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

/** Empty where the map data has no name for the place. */
export function placeName(t: Pick<Tract, "area" | "town">) {
  if (t.area && t.town && t.area !== t.town) return `${t.area}, ${t.town}`;
  return t.town || t.area;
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
  const adults = (key: "heart" | "stroke" | "asthma" | "noRide") => rows.reduce((s, r) => s + (r[key] ?? 0), 0);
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
    heart: adults("heart"), stroke: adults("stroke"), asthma: adults("asthma"), noRide: adults("noRide"),
    uninsured: mean(insured, (r) => r.uninsured ?? 0, (r) => r.people),
  };
}
export type Outcome = ReturnType<typeof outcome>;

/** The named places that lose the most time in all, still in the order of minutes. */
export function mainTowns(towns: Outcome["towns"], count: number) {
  const first = towns.filter((t) => t.name).sort((a, b) => b.people * b.added - a.people * a.added).slice(0, count);
  return towns.filter((t) => first.includes(t));
}

/** For everyone who lost their closest hospital: the minutes they lost, and the minutes still lost if emergency care opened at an existing clinic. */
function withClinic(city: City, closed: number[], site: Site, { gone = [], traffic = null }: Options) {
  const slope = traffic ? traffic.slope : 1, all = [...gone, ...closed];
  return city.tracts.flatMap((t, i) => {
    const [owner, before] = closest(t, gone);
    if (!closed.includes(owner)) return [];
    const [, after] = closest(t, all), now = Math.max(before, Math.min(after, site.minutes[i] ?? Infinity));
    return [{ people: t.people, lost: (after - before) * slope, still: (now - before) * slope }];
  });
}

/** The share of lost minutes that would come back. */
export function recovery(city: City, closed: number[], site: Site, options: Options = {}) {
  let lost = 0, back = 0;
  for (const t of withClinic(city, closed, site, options)) { lost += t.people * t.lost; back += t.people * (t.lost - t.still); }
  return lost ? back / lost : 0;
}

/** How many people would still lose at least `m` minutes. */
export const stillOver = (city: City, closed: number[], site: Site, m: number, options: Options = {}) =>
  withClinic(city, closed, site, options).reduce((sum, t) => sum + (t.still >= m ? t.people : 0), 0);

/** Hospitals inside the view, with how many people have each one as their closest. */
export function hospitalsInView(city: City, gone: number[] = []) {
  const people = new Map<number, number>();
  for (const t of city.tracts) {
    const [owner, minutes] = closest(t, gone);
    /* A few tracts have no road route in the data, so nobody knows which hospital is their closest. */
    if (minutes == null) continue;
    people.set(owner, (people.get(owner) ?? 0) + t.people);
  }
  return city.hospitals
    .map((h, index) => ({ ...h, index, people: people.get(index) ?? 0 }))
    .filter((h) => h.inside && !gone.includes(h.index))
    .sort((a, b) => b.people - a.people);
}
