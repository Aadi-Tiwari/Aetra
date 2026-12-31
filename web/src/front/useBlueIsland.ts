import { useLoaded } from "../shared/hooks.ts";
import { loadMeta } from "../shared/load.ts";
import { type City, indexOf, openCity, type Outcome, outcome } from "../shared/model.ts";

export interface BlueIsland { city: City; metro: number; result: Outcome }

let once: Promise<BlueIsland> | null = null;
export const loadBlueIsland = () => once ??= loadMeta("chicago").then((meta) => {
  const city = openCity(meta), metro = indexOf(city, "metrosouth");
  return { city, metro, result: outcome(city, [metro], { traffic: city.traffic }) };
});

/** The numbers behind the MetroSouth closure, shared by every section that shows them. */
export const useBlueIsland = (when: boolean) => useLoaded(loadBlueIsland, when);
