/* The 686 cars of the map section. Each one stands for 100 people and drives a real route from their street. */

export type Plan = "open" | "closed" | "center";
type Line = number[];
export interface DrivesFile {
  people: number; start: number; slope: number; box: [number, number, number, number];
  hospitals: { name: string; x: number; y: number }[]; clinic: { name: string; x: number; y: number };
  cars: [next: number, open: Line, closed: Line, center: Line | 0][]; water: number[][][];
  /** Minutes by bus and train from each home on a weekday, with MetroSouth open and closed. Null when there is no trip. */
  bus: [open: number | null, closed: number | null][];
}

/** Lines are x, y, empty-road minutes times 100, over and over. */
export const lineFor = ([, open, closed, center]: DrivesFile["cars"][number], plan: Plan) => (plan === "open" ? open : plan === "closed" ? closed : center || closed);

export const usualMinutes = (file: Pick<DrivesFile, "start" | "slope">, line: Line) => file.start + (file.slope * line[line.length - 1]) / 100;

/** Usual-traffic minutes at each point of a line. The fixed part of a trip (getting going, parking) is spread along it. */
export function placeAt(file: Pick<DrivesFile, "start" | "slope">, line: Line, minute: number): { x: number; y: number; angle: number; done: boolean } {
  const total = line[line.length - 1] / 100, all = usualMinutes(file, line), t = Math.min(1, Math.max(0, minute / all)) * total * 100;
  let i = 3;
  while (i < line.length - 3 && line[i + 2] < t) i += 3;
  if (line.length < 6) return { x: line[0], y: line[1], angle: 0, done: minute >= all };
  const [x0, y0, t0, x1, y1, t1] = line.slice(i - 3, i + 3), k = t1 > t0 ? Math.min(1, Math.max(0, (t - t0) / (t1 - t0))) : t > t0 ? 1 : 0;
  return { x: x0 + (x1 - x0) * k, y: y0 + (y1 - y0) * k, angle: Math.atan2(y1 - y0, x1 - x0), done: minute >= all };
}

export const arrivedBy = (file: DrivesFile, plan: Plan, minute: number) => file.cars.filter((car) => usualMinutes(file, lineFor(car, plan)) <= minute).length;
export const averageFor = (file: DrivesFile, plan: Plan) => file.cars.reduce((s, car) => s + usualMinutes(file, lineFor(car, plan)), 0) / file.cars.length;
