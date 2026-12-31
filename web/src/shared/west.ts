import { type City, type Meta, openCity, outcome } from "./model.ts";
import file from "./west-suburban.json";

/** West Suburban Medical Center in Oak Park, closed since March 2026. It is the first hospital in its own small file. */
export const WEST = 0;
export const west: City = openCity(file as unknown as Meta);
export const westResult = outcome(west, [WEST]);
export const westSpots = file.spots;
