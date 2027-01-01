export const CITIES = [["chicago", "Chicago South Side"], ["sf", "San Francisco"], ["houston", "Houston"], ["fresno", "Fresno"], ["nyc", "New York City"]] as const;
export type CityKey = (typeof CITIES)[number][0];
export const isCity = (key: string): key is CityKey => CITIES.some(([k]) => k === key);

/** The hospital each city starts on, and the side it is seen from. */
export const START: Record<CityKey, { id: string; turn: number; tilt: number }> = {
  chicago: { id: "140068", turn: -18, tilt: 40 },
  sf: { id: "ca106381154", turn: -148, tilt: 29 },
  houston: { id: "450035", turn: 28, tilt: 29 },
  fresno: { id: "ca106100717", turn: -20, tilt: 36 },
  nyc: { id: "ny1466", turn: 38, tilt: 29 },
};

/** Metres toward the camera and to the right of a closed hospital that the words leave free on the screen. */
const FREE = [[2900, 2000], [2900, -1200], [0, 2800]] as const;

/** Hospitals where the nearest side that fits would put the red streets behind the words. */
const BETTER: Record<string, number> = { ny1637: 8, ny1628: 173, ny1629: 173 };

/** The side to see a hospital from: the usual one or, close to the map's edge, the nearest one with map in front of the hospital. */
export function facing({ id, x, y }: { id: string; x: number; y: number }, half: number, turn: number) {
  const filled = (degrees: number) => {
    const a = (degrees * Math.PI) / 180, s = Math.sin(a), c = Math.cos(a);
    return FREE.every(([front, right]) => Math.abs(x + front * s + right * c) < half && Math.abs(y - front * c + right * s) < half);
  };
  if (id in BETTER && !filled(turn)) return BETTER[id];
  for (let by = 0; by <= 180; by += 15) for (const side of [turn + by, turn - by]) if (filled(side)) return side;
  return turn;
}
