import { useEffect, useRef } from "react";
import { whole } from "../shared/numbers.ts";
import { page } from "../shared/motion.ts";
import { gsap } from "../shared/gsap.ts";
import { LinkButton } from "../ui/Button.tsx";
import { Words } from "../ui/Words.tsx";
import { useFact, useShow } from "./context.ts";

const RING = 2 * Math.PI * 54;

/** A round button that has to be held. The ring fills while the hospital's lights go out. */
function Hold() {
  const show = useShow(), ring = useRef<SVGCircleElement>(null), held = useRef(false);
  useEffect(() => {
    const draw = () => { if (ring.current) ring.current.style.strokeDashoffset = String(RING * (1 - show.act.hold)); };
    gsap.ticker.add(draw);
    return () => gsap.ticker.remove(draw);
  }, [show]);
  const press = (down: boolean) => { if (held.current === down) return; held.current = down; show.hold(down); };
  return (
    <button
      type="button" className="hold" id="hold"
      onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); press(true); }}
      onPointerUp={() => press(false)} onPointerCancel={() => press(false)} onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (!e.repeat) press(true); } }}
      onKeyUp={() => press(false)} onBlur={() => press(false)}
      /* Screen readers and voice control send a click with no pointer. */
      onClick={(e) => { if (e.detail === 0) show.close(); }}
    >
      <svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="54" /><circle ref={ring} cx="60" cy="60" r="54" strokeDasharray={RING} strokeDashoffset={RING} /></svg>
      <span>Hold to<br />close it</span>
    </button>
  );
}

export function Hero({ shown }: { shown: boolean }) {
  const show = useShow(), closed = useFact((f) => f.closed), ready = useFact((f) => f.ready);
  const { result } = show;
  return (
    <section className="scene hero" data-scene="hero" id="top" aria-labelledby="hero-title">
      <div className="stick">
        <div className="words" data-words>
          {closed && ready
            ? <Words as="h1" key="after" id="hero-title" play>{`${whole(result.people)} people lost their closest emergency room`}</Words>
            : <Words as="h1" key="before" id="hero-title" play when={shown}>See who loses emergency care when a hospital closes</Words>}
          <div className={shown ? "under shown" : "under"}>
            <p>{closed
              ? "MetroSouth in Blue Island, Illinois closed in September 2019. Every red street is now farther from emergency care."
              : "Aetra maps how much longer the trip to an emergency room gets for each neighborhood, and puts it on one page for the public hearing."}</p>
            <p className="actions">
              <LinkButton href={page("try.html")}>Check another hospital</LinkButton>
              {closed && <button type="button" className="plain" id="reopen" onClick={() => show.reopen()}>Open it again</button>}
            </p>
          </div>
        </div>
        {ready && !closed && <div className={shown ? "holder shown" : "holder"}><Hold /></div>}
      </div>
    </section>
  );
}
