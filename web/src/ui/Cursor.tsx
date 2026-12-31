import { useEffect, useRef } from "react";
import { gsap } from "../shared/gsap.ts";

/** A label that follows the pointer. It says what the street under it says, or what the thing under it does. */
export function Cursor({ text }: { text: string }) {
  const el = useRef<HTMLDivElement>(null), label = useRef<HTMLSpanElement>(null), said = useRef("");
  useEffect(() => { said.current = text; if (el.current && label.current && !el.current.dataset.own) { if (text) label.current.textContent = text; el.current.classList.toggle("on", text !== ""); } }, [text]);
  useEffect(() => {
    const node = el.current, words = label.current;
    if (!node || !words || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const x = gsap.quickTo(node, "x", { duration: 0.35, ease: "power3" }), y = gsap.quickTo(node, "y", { duration: 0.35, ease: "power3" });
    let scrolled = 0;
    const leave = () => node.classList.remove("on");
    /* While the page moves, what slides under the pointer has nothing to do with it. */
    const scroll = () => { scrolled = performance.now(); leave(); };
    const move = (e: PointerEvent) => {
      x(e.clientX);
      y(e.clientY);
      if (performance.now() - scrolled < 160) return;
      const own = (e.target as Element | null)?.closest<HTMLElement>("[data-cursor]")?.dataset.cursor ?? "";
      if (own !== (node.dataset.own ?? "")) {
        if (own) { node.dataset.own = own; words.textContent = own; } else { delete node.dataset.own; words.textContent = said.current; }
      }
      node.classList.toggle("on", (own || said.current) !== "");
      node.classList.toggle("left", e.clientX > innerWidth - 300);
    };
    addEventListener("scroll", scroll, { passive: true });
    addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    return () => { removeEventListener("scroll", scroll); removeEventListener("pointermove", move); document.documentElement.removeEventListener("pointerleave", leave); };
  }, []);
  return <div className="cursor" ref={el} aria-hidden="true"><span ref={label} /></div>;
}
