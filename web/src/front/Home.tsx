import { useEffect, useRef } from "react";
import { gsap } from "../shared/gsap.ts";
import { clamp } from "../shared/numbers.ts";
import { Button } from "../ui/Button.tsx";
import { Words } from "../ui/Words.tsx";
import { useFact, useShow } from "./context.ts";

/** One home and its two drives, before and after. Both cars leave together. */
export function Home() {
  const show = useShow(), home = useFact((f) => f.home), flat = useFact((f) => f.flat), failed = useFact((f) => f.failed), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!home) return;
    const cars = box.current?.querySelectorAll<HTMLElement>("i") ?? [];
    const draw = () => [home.before, home.after].forEach((all, i) => {
      const at = Math.min(show.act.race, all);
      cars[i].style.transform = `translateX(${clamp(at / home.after) * 100}%)`;
    });
    gsap.ticker.add(draw);
    return () => gsap.ticker.remove(draw);
  }, [show, home]);
  return (
    <section className="scene home" data-scene="home" id="home" aria-labelledby="home-title">
      <div className="stick">
        <div className="words" data-words>
          <Words id="home-title">One home, two trips to the ER</Words>
          <p>{failed ? "The live map did not load. Reload the page to try again." : `${flat ? "Press Another home to try a different street." : "Pick a red street on the map and the home moves close to it."} Both cars leave at the same time.`}</p>
          {home && (
            <div className="race" ref={box}>
              <div className="lane open"><p><span>MetroSouth, when it was open</span><strong><b>{Math.round(home.before)}</b> min</strong></p><div><i /></div></div>
              <div className="lane lost"><p><span>{home.next}, now</span><strong><b>{Math.round(home.after)}</b> min</strong></p><div><i /></div></div>
              <p className="ride">{home.bus[0] !== null && home.bus[1] !== null
                ? home.bus[1] > home.bus[0] ? <>With no car, it takes <b>{home.bus[1]} minutes</b> by bus or train. With MetroSouth open it would take {home.bus[0]}.</> : <>With no car, it takes <b>{home.bus[1]} minutes</b> by bus or train.</>
                : <>With no car, the closest bus or train stop is more than a 13-minute walk from this home.</>}</p>
              <p className="hide" role="status">From this home, the drive went from {Math.round(home.before)} to {Math.round(home.after)} minutes.</p>
            </div>
          )}
          {home && <p className="actions"><Button id="another" onClick={() => show.anotherHome()}>Another home</Button><button type="button" className="plain" onClick={() => show.race()}>Race again</button></p>}
        </div>
      </div>
    </section>
  );
}
