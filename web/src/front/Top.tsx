import { useEffect, useRef, useState } from "react";
import { gsap } from "../shared/gsap.ts";
import { MOTION, page } from "../shared/motion.ts";
import { Sign } from "../ui/Sign.tsx";
import { Sound } from "../ui/Sound.tsx";
import { useFact, useShow } from "./context.ts";
import type { SceneName } from "./shots.ts";
import { useLenis } from "./useLenis.ts";

const PLACES: [SceneName, string, string][] = [
  ["hero", "top", "Close the hospital"], ["care", "care", "Why minutes matter"], ["home", "home", "One home"], ["clock", "clock", "Everyone at once"], ["next", "next", "Where they go"],
  ["guess", "report", "The state's report"], ["fix", "fix", "Bring care back"], ["hearing", "hearing", "The hearing page"], ["checks", "checks", "How it was checked"], ["act", "act", "What you can do"],
];

/** The name, the sound switch and a menu that shows each part of the city while you choose. */
export function Top({ shown }: { shown: boolean }) {
  const show = useShow(), lenis = useLenis(), dialog = useRef<HTMLDialogElement>(null), [open, setOpen] = useState(false);
  const scene = useFact((f) => f.scene), closed = useFact((f) => f.closed), solid = useFact((f) => f.solid), [away, setAway] = useState(false);

  /* Over parts with a lot of text, the header steps aside while you read down and comes back when you scroll up. */
  useEffect(() => {
    let last = scrollY;
    const move = () => { if (Math.abs(scrollY - last) < 6) return; setAway(scrollY > last); last = scrollY; };
    addEventListener("scroll", move, { passive: true });
    return () => removeEventListener("scroll", move);
  }, []);

  useEffect(() => {
    const d = dialog.current;
    if (!open || !d) return;
    d.showModal();
    const smooth = lenis.current;
    smooth?.stop();
    if (MOTION) gsap.fromTo(d.querySelectorAll("li a"), { yPercent: 110 }, { yPercent: 0, duration: 0.8, stagger: 0.04, ease: "expo.out" });
    return () => { d.close(); smooth?.start(); show.peekAt(null); };
  }, [open, show, lenis]);

  const peek = (scene: SceneName) => { show.peekAt(scene === "hearing" || scene === "checks" || scene === "act" ? null : scene); };
  const go = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    setOpen(false);
    const el = document.getElementById(id);
    if (!el) return;
    history.replaceState(null, "", `#${id}`);
    /* The menu has to let go of the page before it can move. */
    requestAnimationFrame(() => { if (lenis.current) lenis.current.scrollTo(el, { immediate: true, force: true }); else el.scrollIntoView(); });
  };
  return (
    <header className={`top${shown ? " shown" : ""}${solid ? " solid-top" : ""}${solid && away ? " away" : ""}`}>
      <a className="name" href={page("")} data-words><Sign /><span>Aetra</span></a>
      <nav aria-label="Main" data-words>
        <Sound />
        <button type="button" className="menu-button" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(true)}>Menu</button>
      </nav>
      <dialog className="menu" ref={dialog} aria-label="Menu" onClose={() => setOpen(false)} data-lenis-prevent>
        <button type="button" className="menu-button" onClick={() => setOpen(false)}>Close</button>
        <ul>
          {PLACES.map(([name, id, text]) => <li key={id}><a href={`#${id}`} aria-current={scene === name ? "true" : undefined} onPointerEnter={() => peek(name)} onFocus={() => peek(name)} onClick={(e) => go(e, id)}>{name === "hero" && closed ? "See it close" : text}</a></li>)}
          <li><a href={page("try.html")}>Check another hospital</a></li>
        </ul>
      </dialog>
    </header>
  );
}

/** Thin marks on the side that show where you are in the story. */
export function Rail() {
  const scene = useFact((f) => f.scene), shown = PLACES.some(([name]) => name === scene);
  return (
    <nav className={shown ? "rail" : "rail off"} aria-label="Parts of the story">
      {PLACES.map(([name, id, text]) => <a key={id} href={`#${id}`} aria-current={scene === name ? "true" : undefined}><span>{text}</span><i /></a>)}
    </nav>
  );
}
