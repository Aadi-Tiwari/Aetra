import { useEffect, useRef, useState } from "react";
import { gsap } from "../shared/gsap.ts";
import { MOTION } from "../shared/motion.ts";
import { useFact, useShow } from "./context.ts";

/** What has arrived so far, in the order the files come in. */
const LINES = ["", "2020 Census counts", "686 drives", "67,450 street pieces", "170,000 buildings", "60,000 trees", "the hospital"];

/** The name stretches while the city loads, then shrinks into the corner as the streets draw themselves. */
export function Loader({ onDone }: { onDone: () => void }) {
  const show = useShow(), loaded = useFact((f) => f.loaded), ready = useFact((f) => f.ready), failed = useFact((f) => f.failed);
  const box = useRef<HTMLDivElement>(null), name = useRef<HTMLParagraphElement>(null), [gone, setGone] = useState(false);
  useEffect(() => {
    if (!ready) return;
    const late = scrollY > innerHeight * 0.4;
    show.begin(late);
    const target = document.querySelector<HTMLElement>(".top .name span"), from = name.current?.getBoundingClientRect(), to = target?.getBoundingClientRect();
    if (!MOTION || late || !from || !to || !target) { setGone(true); onDone(); return; }
    const line = gsap.timeline({ onComplete: () => setGone(true) });
    line.to(".loader-line", { opacity: 0, duration: 0.3 })
      .to(box.current, { backgroundColor: "rgba(241, 246, 250, 0)", duration: 1.1, ease: "power2.inOut" }, 0.1)
      .to(name.current, { x: to.left - from.left, y: to.top - from.top, scale: to.height / from.height, transformOrigin: "0 0", duration: 1.25, ease: "expo.inOut" }, 0.2)
      .call(onDone, [], 1.15);
    return () => { line.kill(); };
  }, [ready, show, onDone]);
  if (gone) return null;
  return (
    <div className="loader" ref={box} role="status">
      <p className="loader-name" ref={name} style={{ fontStretch: `${75 + loaded * 50}%` }}>Aetra</p>
      <p className="loader-line">{failed ? "The map did not load. Reload the page to try again." : <>Loading {LINES[Math.min(LINES.length - 1, Math.round(loaded * LINES.length))] || "Blue Island, Illinois"}</>}<i style={{ transform: `scaleX(${loaded})` }} /></p>
    </div>
  );
}
