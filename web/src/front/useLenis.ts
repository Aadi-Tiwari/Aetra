import Lenis from "lenis";
import { createContext, type RefObject, useContext, useEffect, useRef } from "react";
import { gsap, ScrollTrigger } from "../shared/gsap.ts";
import { MOTION } from "../shared/motion.ts";

export const LenisContext = createContext<RefObject<Lenis | null>>({ current: null });
export const useLenis = () => useContext(LenisContext);

/** Evens out the mouse wheel. Keyboard, touch and the scroll bar work as usual. */
export function useSmoothScroll() {
  const lenis = useRef<Lenis | null>(null);
  useEffect(() => {
    if (!MOTION) return;
    const l = lenis.current = new Lenis({ autoRaf: false, anchors: true }), run = (t: number) => l.raf(t * 1000);
    l.on("scroll", ScrollTrigger.update);
    gsap.ticker.add(run);
    gsap.ticker.lagSmoothing(0);
    return () => { gsap.ticker.remove(run); l.destroy(); lenis.current = null; };
  }, []);
  return lenis;
}
