/** Honours "reduce motion", unless the page is opened with ?motion=full. */
export const FULL = new URLSearchParams(location.search).get("motion") === "full";
export const MOTION = FULL || !matchMedia("(prefers-reduced-motion: reduce)").matches;

document.documentElement.dataset.motion = MOTION ? "full" : "still";

/** Links between the two pages keep the ?motion=full choice. */
export const page = (path: string) => {
  const [file, hash] = path.split("#");
  return `./${file}${FULL ? "?motion=full" : ""}${hash ? `#${hash}` : ""}`;
};

export const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`;
