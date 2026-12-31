import { useEffect, useRef } from "react";
import { gsap } from "../shared/gsap.ts";
import { whole } from "../shared/numbers.ts";
import { Words } from "../ui/Words.tsx";
import { useFact, useShow } from "./context.ts";
import { LAST_MINUTE } from "./shots.ts";
import { useLenis } from "./useLenis.ts";

/** 686 cars leave at once. Scrolling runs the clock, and so does the slider. */
export function Clock() {
  const show = useShow(), lenis = useLenis(), now = useFact((f) => f.minute), plan = useFact((f) => f.plan), ready = useFact((f) => f.ready);
  const slider = useRef<HTMLInputElement>(null);
  const cars = ready ? show.drives.cars.length : 0, here = ready ? show.arrived(plan, now) : 0;
  /* The handle follows the scroll itself, not the whole minutes in the words. */
  useEffect(() => {
    let last = -1;
    const draw = () => { const el = slider.current; if (!el || show.minute === last) return; last = show.minute; el.value = `${last}`; el.style.setProperty("--at", `${last / LAST_MINUTE}`); };
    gsap.ticker.add(draw);
    return () => gsap.ticker.remove(draw);
  }, [show]);
  const to = (v: number) => {
    const y = show.place("clock", 0.08 + (v / LAST_MINUTE) * 0.84 + 0.0005);
    if (lenis.current) lenis.current.scrollTo(y, { immediate: true }); else scrollTo(0, y);
  };
  return (
    <section className="scene clock" data-scene="clock" id="clock" aria-labelledby="clock-title">
      <div className="stick">
        <div className="words" data-words>
          <Words id="clock-title">Everyone leaves at once</Words>
          <p>Each car is 100 people, driving to their closest emergency room in usual traffic.</p>
          <p className="minute" style={{ fontStretch: `${75 + (now / LAST_MINUTE) * 50}%` }}><b>{now}</b> min</p>
          <p className="count"><strong>{whole(here)} of {whole(cars)}</strong> cars have arrived</p>
          <div className="switch" role="group" aria-label="MetroSouth is">
            {(["open", "closed"] as const).map((p) => <button key={p} type="button" aria-pressed={plan === p} onClick={() => show.setPlan(p)}>{p === "open" ? "Hospital open" : "Hospital closed"}</button>)}
          </div>
        </div>
        <label className="slide" data-cursor="Drag the clock">
          <span className="hide">Minutes since everyone left</span>
          <input ref={slider} type="range" min={0} max={LAST_MINUTE} step="any" defaultValue={0} aria-valuetext={`${now} minutes`} onChange={(e) => to(Number(e.target.value))} onKeyDown={(e) => { const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (by) { e.preventDefault(); to(Math.min(LAST_MINUTE, Math.max(0, Math.round(show.minute) + by))); } }} />
          <span className="ticks" aria-hidden="true">{[0, 5, 10, 15, 20].map((t) => <i key={t}>{t}</i>)}</span>
        </label>
      </div>
    </section>
  );
}
