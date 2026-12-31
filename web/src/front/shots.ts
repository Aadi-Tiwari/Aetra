/* Where the camera is and what the city looks like in each part of the page. The scroll position moves between them. */

import type { Eye } from "../world/World.ts";

export const SCENES = ["hero", "care", "home", "clock", "next", "guess", "fix", "hearing", "checks", "again", "act", "cities", "limits", "end"] as const;
export type SceneName = (typeof SCENES)[number];

/** Numbers from 0 to 1 that the page fades between. */
export interface Mood {
  /** The backdrop that keeps words readable: from one side, from the top, from the foot, or both ends once night falls on the first part. */
  left: number; right: number; top: number; foot: number; sky: number;
  /** Night only falls once the hospital has closed. */
  night: number;
  loss: number;
  /** Lights running along every drive. */
  flow: number;
  /** The two drives from the chosen home. */
  pair: number;
  cars: number;
  /** The new emergency center and the light it brings back. */
  fix: number;
  /** The drive from the state's report. */
  route: number;
}
export type Framing = "pair" | "route";
export interface Stop extends Mood {
  scene: SceneName; at: number; eye: Eye | Framing;
  /** For scenes that need their own view on a phone. The rest are fitted to it by a rule. */
  phone?: Eye;
}

const eye = (x: number, y: number, distance: number, turn: number, tilt: number, shift = 0.17, lift = 0): Eye => ({ x, y, distance, turn, tilt, shift, lift });
const mood = (m: Partial<Mood>): Mood => ({ night: 1, loss: 1, flow: 0, pair: 0, cars: 0, fix: 0, route: 0, left: 0, right: 0, top: 0, foot: 0, sky: 0, ...m });

const TOWERS = eye(200, 700, 21500, 24, 27, 0.1, 0.04), PHONE_TOWERS = eye(300, 700, 43000, 14, 38, 0, 0.0);
export const STOPS: Stop[] = [
  { scene: "hero", at: 0, eye: eye(-8, -26, 95, -140, 5, 0.345, -0.285), phone: eye(20, -20, 420, -134, 9, -0.06, 0.02), ...mood({ flow: 1, sky: 1 }) },
  { scene: "hero", at: 0.35, eye: eye(20, -35, 420, -118, 13, 0.17, -0.2), ...mood({ flow: 1, sky: 1 }) },
  { scene: "hero", at: 1, eye: eye(-100, 300, 5200, -42, 36), ...mood({ flow: 1, sky: 1 }) },
  { scene: "care", at: 0, eye: eye(-8, -26, 46, -136, 5, 0.22, -0.14), ...mood({ loss: 0.25, left: 1 }) },
  { scene: "care", at: 1, eye: eye(-8, -26, 36, -128, 4, 0.22, -0.14), ...mood({ loss: 0.25, left: 1 }) },
  { scene: "home", at: 0, eye: "pair", ...mood({ pair: 1, loss: 0.55, right: 1 }) },
  { scene: "home", at: 1, eye: "pair", ...mood({ pair: 1, loss: 0.55, right: 1 }) },
  { scene: "clock", at: 0.06, eye: eye(0, 900, 21500, -8, 56, 0.17), ...mood({ cars: 1, loss: 0, left: 1 }) },
  { scene: "clock", at: 0.94, eye: eye(100, 1000, 20500, 12, 44, 0.17), ...mood({ cars: 1, loss: 0, left: 1 }) },
  { scene: "next", at: 0.1, eye: TOWERS, phone: PHONE_TOWERS, ...mood({ cars: 1, loss: 0, top: 1, foot: 1 }) },
  { scene: "next", at: 1, eye: { ...TOWERS, turn: 40 }, phone: { ...PHONE_TOWERS, turn: 26 }, ...mood({ cars: 1, loss: 0, top: 1, foot: 1 }) },
  { scene: "guess", at: 0, eye: "route", ...mood({ loss: 0.35, route: 1, left: 1 }) },
  { scene: "guess", at: 1, eye: "route", ...mood({ loss: 0.35, route: 1, left: 1 }) },
  { scene: "fix", at: 0, eye: eye(300, 700, 8600, -10, 46, -0.17), ...mood({ fix: 1, right: 1 }) },
  { scene: "fix", at: 1, eye: eye(300, 700, 7800, 8, 42, -0.17), ...mood({ fix: 1, right: 1 }) },
  { scene: "end", at: 0, eye: eye(30, -40, 900, -140, 22, 0, -0.1), phone: eye(30, -40, 1500, -140, 22, 0, -0.1), ...mood({ night: 0.16, loss: 0, top: 1 }) },
  { scene: "end", at: 1, eye: eye(20, -20, 380, -134, 8, 0, -0.33), phone: eye(20, -20, 660, -134, 8, 0, -0.27), ...mood({ night: 0.16, loss: 0, top: 1 }) },
];
/** These stay in place while the city moves behind them. The words of one fade out before the next ones fade in. */
export const PINNED: SceneName[] = ["hero", "care", "home", "clock", "next", "guess", "fix"];
export const LAST_MINUTE = 20;
/** What a longer trip means for a patient, one at a time as the page scrolls. */
export const CARE_STEPS = 4;
