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
