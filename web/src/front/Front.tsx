import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ScrollTrigger } from "../shared/gsap.ts";
import { canDraw3D } from "../shared/hooks.ts";
import { asset, MOTION } from "../shared/motion.ts";
import { Cursor } from "../ui/Cursor.tsx";
import { Curtain } from "../ui/Curtain.tsx";
import { Act } from "./Act.tsx";
import { Again } from "./Again.tsx";
import { Care } from "./Care.tsx";
import { Checks } from "./Checks.tsx";
import { Cities } from "./Cities.tsx";
import { Clock } from "./Clock.tsx";
import { ShowContext, useFact } from "./context.ts";
import { End } from "./End.tsx";
import { Fix } from "./Fix.tsx";
import { Guess } from "./Guess.tsx";
import { Hearing } from "./Hearing.tsx";
import { Hero } from "./Hero.tsx";
import { Home } from "./Home.tsx";
import { Limits } from "./Limits.tsx";
import { Loader } from "./Loader.tsx";
import { Next } from "./Next.tsx";
import { Show } from "./Show.ts";
import type { SceneName } from "./shots.ts";
import { Rail, Top } from "./Top.tsx";
import { LenisContext, useSmoothScroll } from "./useLenis.ts";
import { gsap } from "../shared/gsap.ts";

declare global { interface Window { ready?: boolean; show?: Show } }

const params = new URLSearchParams(location.search);

/** Pictures of the same views, for browsers that can't draw the city. */
function Still() {
  const flat = useFact((f) => f.flat), scene = useFact((f) => f.scene), closed = useFact((f) => f.closed), clinic = useFact((f) => f.clinic), plan = useFact((f) => f.plan);
  const name: Record<SceneName, string> = { hero: closed ? "closed" : "open", care: "care", home: "home", clock: plan === "open" ? "clock-open" : "clock", next: "next", guess: "guess", fix: clinic === null ? "fix" : "fixed", hearing: "fix", checks: "fix", again: "fix", act: "fix", cities: "end", limits: "end", end: "end" };
  return flat && <picture><source media="(max-width: 820px)" srcSet={asset(`stills/${name[scene]}-phone.webp`)} /><img className="still" src={asset(`stills/${name[scene]}.webp`)} alt="" /></picture>;
}

/** On its own, because it changes with every street the pointer crosses. */
function Hint() { return <Cursor text={useFact((f) => f.under)} />; }

function Page() {
  const [shown, setShown] = useState(false), done = useCallback(() => { setShown(true); window.ready = true; }, [setShown]);
  const dark = useFact((f) => f.dark);
  /* Kept between renders, so day turning to night doesn't redo every part of the page. */
  const parts = useMemo(() => (
    <main>
      <Hero shown={shown} />
      <Care />
      <Home />
      <Clock />
      <Next />
      <Guess />
      <Fix />
      <Hearing />
      <Checks />
      <Again />
      <Act />
      <Cities />
      <Limits />
      <End />
    </main>
  ), [shown]);
  return (
    <div className={dark ? "page dark" : "page"}>
      <a className="skip" href="#hearing">Skip to the hearing page</a>
      <Top shown={shown} />
      <Rail />
      {parts}
      <Loader onDone={done} />
      <Hint />
      <Curtain ready={shown} />
    </div>
  );
}

export function Front() {
  const [show] = useState(() => new Show()), canvas = useRef<HTMLCanvasElement>(null), tags = useRef<HTMLDivElement>(null), shade = useRef<HTMLDivElement>(null), lenis = useSmoothScroll();
  useEffect(() => {
    if (!tags.current || !shade.current) return;
    window.show = show;
    const quality = Number(params.get("quality")) || (innerWidth <= 820 || (navigator.hardwareConcurrency ?? 8) <= 4 ? 0.5 : 1);
    show.open(canDraw3D() ? canvas.current : null, tags.current, shade.current, quality).catch((e: unknown) => { console.error(e); show.facts.set({ failed: true }); });
    const size = () => show.resize(), over = (e: PointerEvent) => show.move(e.clientX, e.clientY, e.target === canvas.current);
    const click = (e: MouseEvent) => { if (e.target === canvas.current) show.click(e.clientX, e.clientY); };
    const focus = (e: FocusEvent) => {
      const el = e.target as Element, y = el.matches(":focus-visible") ? show.find(el) : null;
      if (y === null) return;
      if (lenis.current) lenis.current.scrollTo(y, { immediate: true }); else scrollTo({ top: y, behavior: "instant" });
    };
    gsap.ticker.add(show.tick);
    addEventListener("focusin", focus);
    ScrollTrigger.addEventListener("refresh", size);
    addEventListener("pointermove", over, { passive: true });
    addEventListener("click", click);
    void document.fonts.ready.then(() => { ScrollTrigger.refresh(); if (location.hash) document.querySelector(location.hash)?.scrollIntoView(); });
    return () => { gsap.ticker.remove(show.tick); ScrollTrigger.removeEventListener("refresh", size); removeEventListener("pointermove", over); removeEventListener("click", click); removeEventListener("focusin", focus); };
  }, [show, lenis]);
  return (
    <ShowContext.Provider value={show}>
      <LenisContext.Provider value={lenis}>
        <canvas className="world" ref={canvas} aria-hidden="true" data-motion={MOTION} />
        <Still />
        <div className="shade" ref={shade} aria-hidden="true"><i className="left" /><i className="right" /><i className="top" /><i className="foot" /></div>
        <div className="tags" ref={tags} />
        <Page />
      </LenisContext.Provider>
    </ShowContext.Provider>
  );
}
