import { useCallback, useLayoutEffect, useRef } from "react";
import { gsap, useGSAP } from "../shared/gsap.ts";
import { canDraw3D, useNear } from "../shared/hooks.ts";
import { asset, MOTION, page } from "../shared/motion.ts";
import { Paper } from "../shared/Paper.tsx";
import { Steps } from "../shared/Steps.tsx";
import { LinkButton } from "../ui/Button.tsx";
import { Words } from "../ui/Words.tsx";
import { clamp } from "../shared/numbers.ts";
import { Reel } from "./Film.tsx";
import { useBlueIsland } from "./useBlueIsland.ts";

/** The real page for the hearing, and what to do with it. The page lies half over the film of the room it is meant for. */
export function Hearing() {
  const box = useRef<HTMLElement>(null), hall = useRef<HTMLDivElement>(null), sheet = useRef<HTMLDivElement>(null), blue = useBlueIsland(useNear(box, "1200px", true));
  /* The film walks up to the microphone while the empty room scrolls by. Nobody is shown. */
  const at = useCallback(() => {
    const r = hall.current?.getBoundingClientRect();
    return r ? clamp((innerHeight * 0.8 - r.top) / (innerHeight * 0.8 + r.height * 0.45)) : 0;
  }, []);
  /* The paper keeps its printed proportions and is made smaller where there is less room. */
  useLayoutEffect(() => {
    const el = sheet.current;
    if (!el) return;
    const watch = new ResizeObserver(() => el.style.setProperty("--fit", `${Math.min(1, el.clientWidth / 816)}`));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  useGSAP(() => {
    if (!MOTION || !blue) return;
    gsap.fromTo(sheet.current, { yPercent: 14, rotation: 2.4 }, { yPercent: 0, rotation: 0, ease: "none", scrollTrigger: { trigger: sheet.current, start: "top bottom", end: "top 30%", scrub: 0.5, invalidateOnRefresh: true } });
  }, { scope: box, dependencies: [blue], revertOnUpdate: true });
  return (
    <section className="hearing" data-scene="hearing" id="hearing" ref={box} aria-labelledby="hearing-title">
      <div className="hall" ref={hall}>
        <Reel name="hearing" at={at} ended={false} />
        <div className="over">
          <Words id="hearing-title">Bring one page to the hearing</Words>
          <p>In Illinois, the public can ask for a hearing when a hospital applies to close. At MetroSouth's, each speaker was asked to keep to three minutes.</p>
          <p className="actions"><LinkButton href={page("try.html#page")}>Open the page</LinkButton>{canDraw3D() && <a className="plain" href={page("try.html#metrosouth")}>Add your own street</a>}</p>
        </div>
      </div>
      <div className="solid take" data-light>
        <div className="text">
          <Steps illinois />
          <p className="small">These are Illinois' rules, checked on January 1, 2027. Each notice has the exact dates.</p>
        </div>
        <div className="slot" ref={sheet} aria-hidden="true">{blue && <Paper city={blue.city} closed={[blue.metro]} result={blue.result} picture={asset("metrosouth-map.webp")} real="metrosouth" preview />}</div>
      </div>
    </section>
  );
}
