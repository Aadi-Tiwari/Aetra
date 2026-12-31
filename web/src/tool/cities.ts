import type { Eye } from "../world/World.ts";

export const CITIES = [["chicago", "Chicago South Side"], ["sf", "San Francisco"], ["houston", "Houston"], ["fresno", "Fresno"], ["nyc", "New York City"]] as const;
export type CityKey = (typeof CITIES)[number][0];
export const isCity = (key: string): key is CityKey => CITIES.some(([k]) => k === key);

/** The first view of each city. */
export const START: Record<CityKey, Omit<Eye, "shift" | "lift">> = {
  chicago: { x: 600, y: 1500, distance: 14500, turn: -18, tilt: 48 },
  sf: { x: 1700, y: 1800, distance: 6800, turn: -148, tilt: 27 },
  houston: { x: 200, y: 1300, distance: 7200, turn: 28, tilt: 28 },
  fresno: { x: 300, y: 0, distance: 9000, turn: -20, tilt: 36 },
  nyc: { x: -2600, y: 3200, distance: 7600, turn: 38, tilt: 27 },
};
