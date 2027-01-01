import { useCallback, useEffect, useRef, useState } from "react";
import { gsap } from "../shared/gsap.ts";
import { MOTION, page } from "../shared/motion.ts";
import { clamp, whole } from "../shared/numbers.ts";
import { LinkButton } from "../ui/Button.tsx";
import { Words } from "../ui/Words.tsx";
import { Reel, through } from "./Film.tsx";
import { useBlueIsland } from "./useBlueIsland.ts";
import { useLenis } from "./useLenis.ts";

/** Where in this part the lights start to go out, where the last one is out, and where the words change. */
const FROM = 0.04, TO = 0.72, TURN = 0.44;

/** The hospital goes dark while you scroll, one window after another. */
export function Hero() {
  const box = useRef<HTMLElement>(null), lenis = useLenis(), blue = useBlueIsland(true), [closed, setClosed] = useState(false);
  const at = useCallback(() => clamp((through(box.current) - FROM) / (TO - FROM)), []);
  useEffect(() => {
    const watch = () => setClosed(through(box.current) > TURN);
    gsap.ticker.add(watch);
    return () => gsap.ticker.remove(watch);
  }, []);
  /* The camera settles once when the page opens. After that, only the scroll moves the film. */
  useEffect(() => {
    if (!MOTION) return;
    const push = box.current?.querySelector(".film")?.animate([{ transform: "scale(1.08)" }, { transform: "none" }], { duration: 3200, easing: "cubic-bezier(0.16, 1, 0.3, 1)" });
    return () => push?.cancel();
  }, []);
  const play = () => {
    const el = box.current;
    if (!el) return;
    const y = closed ? 0 : el.offsetTop + (el.offsetHeight - innerHeight) * (TO + 0.04);
    if (lenis.current) lenis.current.scrollTo(y, { duration: closed ? 1.6 : 4.2, easing: (t) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2) }); else scrollTo({ top: y, behavior: MOTION ? "smooth" : "instant" });
  };
  return (
    <section className="reel hero" data-scene="hero" id="top" ref={box} aria-labelledby="hero-title">
      <div className="stick">
        <Reel name="close" at={at} ended={closed} model />
        <div className="over">
          {closed && blue
            ? <Words as="h1" key="after" id="hero-title" play>{`${whole(blue.result.people)} people lost their closest emergency room`}</Words>
            : <Words as="h1" key="before" id="hero-title" play>See who loses emergency care when a hospital closes</Words>}
          <div className="under">
            <p>{closed
              ? "MetroSouth Medical Center in Blue Island, Illinois closed in September 2019."
              : "Aetra maps how much longer the trip to an emergency room gets for each neighborhood, and puts it on one page for the public hearing."}</p>
            <p className="actions">
              <LinkButton href={page("try.html")}>Check another hospital</LinkButton>
              <button type="button" className="plain" id="play" onClick={play}>{closed ? "Open it again" : "Close this one"}</button>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
