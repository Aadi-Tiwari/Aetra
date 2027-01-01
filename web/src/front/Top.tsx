import { useEffect, useState } from "react";
import { page } from "../shared/motion.ts";
import { Sign } from "../ui/Sign.tsx";
import { useFact } from "./context.ts";

const PLACES = [["care", "Why it matters"], ["home", "The map"], ["checks", "The evidence"], ["hearing", "The hearing"]] as const;

/** The name and the way to the tool. It steps aside while you read down and comes back when you scroll up. */
export function Top() {
  const scene = useFact((f) => f.scene), [away, setAway] = useState(false), [light, setLight] = useState(false), [start, setStart] = useState(true);
  useEffect(() => {
    let last = scrollY;
    const move = () => {
      setStart(scrollY < innerHeight * 0.5);
      setLight([...document.querySelectorAll("[data-light]")].some((el) => { const b = el.getBoundingClientRect(); return b.top < 40 && b.bottom > 40; }));
      if (Math.abs(scrollY - last) < 6) return;
      setAway(scrollY > last && scrollY > innerHeight * 0.5);
      last = scrollY;
    };
    move();
    addEventListener("scroll", move, { passive: true });
    return () => removeEventListener("scroll", move);
  }, []);
  return (
    <header className={`top shown${start ? "" : " solid-top"}${light ? " light" : ""}${away ? " away" : ""}`}>
      <a className="name" href={page("")} data-words><Sign /><span>Aetra</span></a>
      <nav aria-label="Main" data-words>
        {PLACES.map(([name, text]) => <a key={name} className="place" href={`#${name}`} aria-current={scene === name ? "true" : undefined}>{text}</a>)}
        <a className="go" href={page("try.html")}>Check a hospital</a>
      </nav>
    </header>
  );
}
