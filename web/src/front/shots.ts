/* Where the camera is over the live map. The scroll position moves between these. */

import type { Eye } from "../world/World.ts";

/** Every part of the page, in order. The map shows in two of them. */
export const SCENES = ["hero", "care", "home", "fix", "checks", "again", "hearing", "cities", "limits", "end"] as const;
export type SceneName = (typeof SCENES)[number];

/** Numbers from 0 to 1 that the page fades between. */
export interface Mood {
  /** The backdrop that keeps words readable: from the side, or from the foot on a phone. */
  right: number; foot: number;
  /** How red the streets are that lost time. */
  loss: number;
  /** The two drives from the chosen home. */
  pair: number;
  /** The new emergency center and the light it brings back. */
  fix: number;
}
export interface Stop extends Mood { scene: SceneName; at: number; eye: Eye | "pair" }

const HOME = { eye: "pair", right: 1, foot: 0, loss: 0.55, pair: 1, fix: 0 } as const, FIX = { right: 1, foot: 0, loss: 1, pair: 0, fix: 1 } as const;
export const STOPS: Stop[] = [
  { scene: "home", at: 0, ...HOME },
  { scene: "home", at: 1, ...HOME },
  { scene: "fix", at: 0, eye: { x: 300, y: 700, distance: 8600, turn: -10, tilt: 46, shift: -0.17, lift: 0 }, ...FIX },
  { scene: "fix", at: 1, eye: { x: 300, y: 700, distance: 7800, turn: 8, tilt: 42, shift: -0.17, lift: 0 }, ...FIX },
];
/** These stay in place while the map moves behind them. The words of one fade out before the next ones fade in. */
export const PINNED: SceneName[] = ["home", "fix"];
