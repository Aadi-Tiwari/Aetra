import { useEffect, useRef } from "react";
import { gsap, useGSAP } from "../shared/gsap.ts";
import { asset, MOTION, page } from "../shared/motion.ts";
import { clamp } from "../shared/numbers.ts";
import { Words } from "../ui/Words.tsx";

const CITIES = [["chicago", "Chicago South Side"], ["sf", "San Francisco"], ["houston", "Houston"], ["fresno", "Fresno"], ["nyc", "New York City"]] as const;

/** Five cities in a row that can be thrown with the mouse. Touch, wheel and keyboard scroll it the usual way. */
export function Cities() {
  const row = useRef<HTMLUListElement>(null), dragged = useRef(false);
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    let from = 0, start = 0, last = 0, speed = 0, stamp = 0, held = false;
    const down = (e: PointerEvent) => { if (e.pointerType !== "mouse" || e.button) return; held = true; dragged.current = false; from = last = e.clientX; start = el.scrollLeft; speed = 0; stamp = e.timeStamp; gsap.killTweensOf(el); };
    const move = (e: PointerEvent) => {
      if (!held) return;
      if (Math.abs(e.clientX - from) > 6 && !dragged.current) { dragged.current = true; el.classList.add("held"); }
      const dt = Math.max(1, e.timeStamp - stamp);
      speed = speed * 0.6 + ((last - e.clientX) / dt) * 0.4;
      last = e.clientX;
      stamp = e.timeStamp;
      el.scrollLeft = start + from - e.clientX;
    };
    const up = (e: PointerEvent) => {
      if (!held) return;
      held = false;
      el.classList.remove("held");
      if (MOTION && e.timeStamp - stamp < 90) gsap.to(el, { scrollLeft: clamp(el.scrollLeft + speed * 520, 0, el.scrollWidth - el.clientWidth), duration: 1.3, ease: "expo.out" });
    };
    el.addEventListener("pointerdown", down);
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    return () => { el.removeEventListener("pointerdown", down); removeEventListener("pointermove", move); removeEventListener("pointerup", up); };
  }, []);
  useGSAP(() => {
    if (!MOTION) return;
    gsap.from(row.current, { x: () => innerWidth * 0.55, ease: "none", scrollTrigger: { trigger: row.current, start: "top bottom", end: "center center", scrub: 0.6, invalidateOnRefresh: true } });
    gsap.fromTo(".cities img", { xPercent: -7 }, { xPercent: 7, ease: "none", scrollTrigger: { trigger: row.current, start: "top bottom", end: "bottom top", scrub: true } });
  }, { scope: row });
  return (
    <section className="solid cities" data-light data-scene="cities" id="towns" aria-labelledby="towns-title">
      <div className="text"><Words id="towns-title">Five cities to try</Words><p>Pick a city and close a hospital in it. You see who ends up farther from an emergency room, and get a page to print.</p></div>
      <ul ref={row} data-cursor="Drag, or click a city">
        {CITIES.map(([id, name]) => (
          <li key={id}>
            <a href={page(`try.html#${id}`)} draggable={false} onClick={(e) => { /* The end of a drag is not a click. The keyboard has no drag, and reports no presses. */ if (dragged.current && e.detail) e.preventDefault(); }}>
              <span className="view"><img src={asset(`cities/${id}.webp`)} width={1200} height={1500} loading="lazy" alt="" draggable={false} /></span>
              <span className="city">{name}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
