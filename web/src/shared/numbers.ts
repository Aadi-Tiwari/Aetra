export const whole = (n: number) => Math.round(n).toLocaleString("en-US");
/** For estimates, which are never exact to the person. */
export const about = (n: number) => (n >= 1000 ? Math.round(n / 100) * 100 : Math.round(n / 10) * 10).toLocaleString("en-US");
/** Minutes added to a drive, in whole minutes. 0 means less than one. */
export const step = (n: number) => (n < 0.95 ? 0 : Math.round(n));
export const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v));
export const ease = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** A smooth curve through points that never swings past them. The middle two points are the ones around `at`, the outer two decide how fast it goes through them. */
export function glide(x: readonly number[], v: readonly number[], at: number) {
  const slope = (i: number) => (v[i + 1] - v[i]) / Math.max(1, x[i + 1] - x[i]), meet = (a: number, b: number) => (a * b > 0 ? (2 * a * b) / (a + b) : 0);
  const run = Math.max(1, x[2] - x[1]), t = clamp((at - x[1]) / run), from = meet(slope(0), slope(1)) * run, to = meet(slope(1), slope(2)) * run, s = 1 - t;
  return s * s * (1 + 2 * t) * v[1] + s * s * t * from + t * t * (3 - 2 * t) * v[2] - t * t * s * to;
}
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
