import { useEffect, useRef, useState } from "react";
import { gsap } from "../shared/gsap.ts";
import { useNear } from "../shared/hooks.ts";
import { asset, MOTION } from "../shared/motion.ts";

const PHONE = matchMedia("(max-width: 820px)").matches ? "-phone" : "";
const film = (name: string, kind: string) => asset(`films/${name}${PHONE}${kind}`);

/** Says that a film is not real footage. The hospital comes from our 3D model, the other two scenes from a description. */
const Made = ({ model = false }: { model?: boolean }) => <p className="made">{model ? "Illustration made with AI from our 3D model" : "Illustration made with AI"}</p>;

/** A film that the scroll position plays, forwards and backwards. `at` says how far along it is, from 0 to 1.
    With motion reduced, or if the film does not load, there are two pictures instead, and `ended` picks one.
    `model` is for the films that start from our 3D model of the hospital. */
export function Reel({ name, at, ended, model = false }: { name: string; at: () => number; ended: boolean; model?: boolean }) {
  const box = useRef<HTMLDivElement>(null), video = useRef<HTMLVideoElement>(null), near = useNear(box, "2500px", true), [src, setSrc] = useState(""), [stills, setStills] = useState(!MOTION);
  useEffect(() => {
    if (!MOTION || !near) return;
    let url = "", live = true;
    /* Kept in memory, so going to any frame never waits for the network. */
    fetch(film(name, ".mp4")).then((r) => { if (!r.ok) throw new Error(`${r.status} ${r.url}`); return r.blob(); }).then((b) => { if (live) setSrc(url = URL.createObjectURL(b)); }).catch((e: unknown) => { console.error(e); if (live) setStills(true); });
    return () => { live = false; URL.revokeObjectURL(url); };
  }, [name, near]);
  useEffect(() => {
    const seek = () => {
      const v = video.current;
      if (!v || v.readyState < 2 || v.seeking) return;
      const to = at() * (v.duration - 0.06);
      if (Math.abs(v.currentTime - to) > 0.02) v.currentTime = to;
    };
    gsap.ticker.add(seek);
    return () => gsap.ticker.remove(seek);
  }, [at]);
  return (
    <div className="film" ref={box}>
      <img src={film(name, "-first.webp")} alt="" />
      {stills && <img className={ended ? "" : "off"} src={film(name, "-last.webp")} alt="" loading="lazy" />}
      {/* Phones only show a film's frames after it has been played once. */}
      {src && <video ref={video} src={src} muted playsInline preload="auto" onLoadedData={(e) => { const v = e.currentTarget; v.play().then(() => v.pause(), () => {}); }} />}
      <Made model={model} />
    </div>
  );
}

/** A film that repeats while it is on screen. It can be paused, and it starts paused when motion is reduced. */
export function Loop({ name }: { name: string }) {
  const box = useRef<HTMLDivElement>(null), video = useRef<HTMLVideoElement>(null), near = useNear(box, "900px", true), seen = useNear(box), [paused, setPaused] = useState(!MOTION);
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (seen && !paused) v.play().catch(() => {}); else v.pause();
  }, [near, seen, paused]);
  return (
    <div className="film" ref={box}>
      <img src={film(name, ".webp")} alt="" loading="lazy" />
      {near && <video ref={video} src={film(name, ".mp4")} muted loop playsInline preload={paused ? "none" : "auto"} />}
      <Made />
      <button type="button" className="pause" onClick={() => setPaused(!paused)}>{paused ? "Play film" : "Pause film"}</button>
    </div>
  );
}

/** How far a tall part has scrolled past, from 0 to 1. */
export const through = (el: HTMLElement | null) => (el ? Math.min(1, Math.max(0, -el.getBoundingClientRect().top / Math.max(1, el.offsetHeight - innerHeight))) : 0);
