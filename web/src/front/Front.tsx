import { useEffect, useRef, useState } from "react";
import { gsap, ScrollTrigger } from "../shared/gsap.ts";
import { canDraw3D } from "../shared/hooks.ts";
import { asset, MOTION } from "../shared/motion.ts";
import { Cursor } from "../ui/Cursor.tsx";
import { Curtain } from "../ui/Curtain.tsx";
import { Again } from "./Again.tsx";
import { Care } from "./Care.tsx";
import { Checks } from "./Checks.tsx";
import { Cities } from "./Cities.tsx";
import { ShowContext, useFact } from "./context.ts";
import { End } from "./End.tsx";
import { Fix } from "./Fix.tsx";
import { Hearing } from "./Hearing.tsx";
import { Hero } from "./Hero.tsx";
import { Home } from "./Home.tsx";
import { Limits } from "./Limits.tsx";
import { Show } from "./Show.ts";
import { Top } from "./Top.tsx";
import { LenisContext, useSmoothScroll } from "./useLenis.ts";

declare global { interface Window { ready?: boolean; show?: Show } }

const params = new URLSearchParams(location.search);

/** A picture of the same view, until the live map is ready and for browsers that can't draw it. */
function Still() {
  const live = useFact((f) => f.ready && !f.flat), fix = useFact((f) => f.scene !== "hero" && f.scene !== "care" && f.scene !== "home"), clinic = useFact((f) => f.clinic), name = fix ? (clinic === null ? "fix" : "fixed") : "home";
  return !live && <picture><source media="(max-width: 820px)" srcSet={asset(`stills/${name}-phone.webp`)} /><img className="still" src={asset(`stills/${name}.webp`)} alt="" loading="lazy" /></picture>;
}

/** On its own, because it changes with every street the pointer crosses. */
function Hint() { return <Cursor text={useFact((f) => f.under)} />; }

export function Front() {
  const [show] = useState(() => new Show()), canvas = useRef<HTMLCanvasElement>(null), tags = useRef<HTMLDivElement>(null), shade = useRef<HTMLDivElement>(null), main = useRef<HTMLElement>(null), lenis = useSmoothScroll();
  useEffect(() => {
    if (!tags.current || !shade.current) return;
    window.show = show;
    window.ready = true;
    const quality = Number(params.get("quality")) || (innerWidth <= 820 || (navigator.hardwareConcurrency ?? 8) <= 4 ? 0.5 : 1);
    show.open(canDraw3D() ? canvas.current : null, tags.current, shade.current, quality).catch((e: unknown) => { console.error(e); show.facts.set({ failed: true }); });
    const size = () => show.resize(), over = (e: PointerEvent) => show.move(e.clientX, e.clientY, e.target === canvas.current);
    const click = (e: MouseEvent) => { if (e.target === canvas.current) show.click(e.clientX, e.clientY); };
    const focus = (e: FocusEvent) => {
      const el = e.target as Element, y = el.matches(":focus-visible") ? show.find(el) : null;
      if (y === null) return;
      if (lenis.current) lenis.current.scrollTo(y, { immediate: true }); else scrollTo({ top: y, behavior: "instant" });
    };
    /* Some parts load their numbers as you come near and grow. Everything below them has moved then. */
    const grown = new ResizeObserver(() => { show.measure(); ScrollTrigger.refresh(true); });
    if (main.current) grown.observe(main.current);
    gsap.ticker.add(show.tick);
    addEventListener("focusin", focus);
    ScrollTrigger.addEventListener("refresh", size);
    addEventListener("pointermove", over, { passive: true });
    addEventListener("click", click);
    void document.fonts.ready.then(() => { ScrollTrigger.refresh(); if (location.hash) document.querySelector(location.hash)?.scrollIntoView(); });
    return () => { grown.disconnect(); gsap.ticker.remove(show.tick); ScrollTrigger.removeEventListener("refresh", size); removeEventListener("pointermove", over); removeEventListener("click", click); removeEventListener("focusin", focus); };
  }, [show, lenis]);
  return (
    <ShowContext.Provider value={show}>
      <LenisContext.Provider value={lenis}>
        <canvas className="world" ref={canvas} aria-hidden="true" data-motion={MOTION} />
        <Still />
        <div className="shade" ref={shade} aria-hidden="true"><i className="right" /><i className="foot" /></div>
        <div className="tags" ref={tags} />
        <div className="page dark">
          <a className="skip" href="#hearing">Skip to the hearing page</a>
          <Top />
          <main ref={main}>
            <Hero />
            <Care />
            <Home />
            <Fix />
            <Checks />
            <Again />
            <Hearing />
            <Cities />
            <Limits />
            <End />
          </main>
          <Hint />
          <Curtain ready />
        </div>
      </LenisContext.Provider>
    </ShowContext.Provider>
  );
}
