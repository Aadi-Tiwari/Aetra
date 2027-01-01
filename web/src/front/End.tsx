import { useCallback, useEffect, useRef, useState } from "react";
import { gsap } from "../shared/gsap.ts";
import { page } from "../shared/motion.ts";
import { clamp } from "../shared/numbers.ts";
import { LinkButton } from "../ui/Button.tsx";
import { Words } from "../ui/Words.tsx";
import { Reel, through } from "./Film.tsx";

/** Morning comes and the lights go back on. */
export function End() {
  const box = useRef<HTMLElement>(null), at = useCallback(() => clamp(through(box.current) / 0.85), []), [lit, setLit] = useState(false);
  useEffect(() => {
    const watch = () => setLit(at() > 0.5);
    gsap.ticker.add(watch);
    return () => gsap.ticker.remove(watch);
  }, [at]);
  return (
    <>
      <section className={lit ? "reel end lit" : "reel end"} data-scene="end" id="start" ref={box} aria-labelledby="end-title">
        <div className="stick">
          <Reel name="open" at={at} ended={lit} model />
          <div className="over">
            <Words as="h2" id="end-title">Is a hospital near you closing?</Words>
            <div className="under">
              <p>Illinois posts applications to close on its <a href="https://hfsrb.illinois.gov/">review board's site</a>. If your hospital is on one of these maps, close it here first and see what changes.</p>
              <p className="actions"><LinkButton href={page("try.html")}>Check another hospital</LinkButton></p>
            </div>
          </div>
        </div>
      </section>
      {/* The map data and the county photo may only be used with their owners named here. The full list is in the README. */}
      <footer className="site-footer">
        <p className="call"><strong>In an emergency, call 911.</strong> Aetra shows drive times for public meetings. It does not give medical advice.</p>
        <p>Map data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> and <a href="https://docs.overturemaps.org/attribution/">Overture Maps Foundation</a>. Aerial photo © Cook County, Illinois. The films are illustrations made with AI. <a href="https://github.com/Aadi-Tiwari/Aetra#data-and-credits">All sources</a></p>
      </footer>
    </>
  );
}
