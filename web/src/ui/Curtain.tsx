import { useEffect } from "react";
import { gsap } from "../shared/gsap.ts";
import { MOTION } from "../shared/motion.ts";

const KEY = "aetra-curtain", BARS = 6;

/** Links to the other page close a curtain first, and the next page opens it. */
export function Curtain({ ready }: { ready: boolean }) {
  useEffect(() => {
    if (!MOTION) return;
    const go = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest("a");
      if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || a.origin !== location.origin || a.pathname === location.pathname || a.target) return;
      e.preventDefault();
      sessionStorage.setItem(KEY, "1");
      gsap.set(".curtain", { visibility: "visible" });
      gsap.fromTo(".curtain i", { scaleY: 0, transformOrigin: "50% 100%" }, { scaleY: 1, duration: 0.55, stagger: 0.045, ease: "expo.inOut", onComplete: () => { location.href = a.href; } });
    };
    /* Coming back with the back button must not leave the curtain shut. */
    const shown = (e: PageTransitionEvent) => { if (e.persisted) gsap.set(".curtain", { visibility: "hidden" }); };
    document.addEventListener("click", go);
    addEventListener("pageshow", shown);
    return () => { document.removeEventListener("click", go); removeEventListener("pageshow", shown); };
  }, []);
  useEffect(() => {
    if (!ready) return;
    sessionStorage.removeItem(KEY);
    if (!MOTION) { gsap.set(".curtain", { visibility: "hidden" }); return; }
    gsap.to(".curtain i", { scaleY: 0, transformOrigin: "50% 0%", duration: 0.7, stagger: 0.045, ease: "expo.inOut", onComplete: () => { gsap.set(".curtain", { visibility: "hidden" }); } });
  }, [ready]);
  const shut = MOTION && sessionStorage.getItem(KEY) !== null;
  return <div className="curtain" aria-hidden="true" style={{ visibility: shut ? "visible" : "hidden" }}>{Array.from({ length: BARS }, (_, i) => <i key={i} />)}</div>;
}
