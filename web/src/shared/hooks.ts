import { type RefObject, useEffect, useState } from "react";

/** True while the element is on screen, or within `margin` of it. With `once` it stays true. */
export function useNear(ref: RefObject<Element | null>, margin = "0px", once = false) {
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    const watch = new IntersectionObserver(([e]) => {
      setNear((was) => e.isIntersecting || (once && was));
      if (once && e.isIntersecting) watch.disconnect();
    }, { rootMargin: margin });
    watch.observe(ref.current);
    return () => watch.disconnect();
  }, [ref, margin, once]);
  return near;
}

/** Loads something once `when` is true. */
export function useLoaded<T>(load: () => Promise<T>, when: boolean) {
  const [value, setValue] = useState<T | null>(null);
  useEffect(() => {
    if (!when) return;
    let live = true;
    load().then((v) => { if (live) setValue(v); }, (e: unknown) => console.error(e));
    return () => { live = false; };
    // The loader is a constant of each caller.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [when]);
  return value;
}

let known: "none" | "slow" | "fast" | null = null;
/** What this computer can draw. "slow" means it has no graphics card to draw with, so its processor would have to. */
export function power() {
  if (known === null) {
    const gl = document.createElement("canvas").getContext("webgl2"), info = gl?.getExtension("WEBGL_debug_renderer_info");
    const name = gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
    known = !gl ? "none" : /swiftshader|llvmpipe|softpipe|basic render|software/i.test(name) ? "slow" : "fast";
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  }
  return known;
}
/** The street and the cars need a graphics card. Everyone else gets pictures of the same scenes. */
export const canDraw3D = () => power() === "fast";
