import { type AnchorHTMLAttributes, type ButtonHTMLAttributes, type ReactNode, type RefObject, useEffect, useRef } from "react";
import { gsap } from "../shared/gsap.ts";
import { MOTION } from "../shared/motion.ts";

/** Leans a little toward the pointer, and springs back when it leaves. */
function useLean(el: RefObject<HTMLElement | null>, reach = 0.28) {
  useEffect(() => {
    const node = el.current;
    if (!node || !MOTION || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const x = gsap.quickTo(node, "x", { duration: 0.6, ease: "elastic.out(1, 0.45)" }), y = gsap.quickTo(node, "y", { duration: 0.6, ease: "elastic.out(1, 0.45)" });
    const move = (e: PointerEvent) => { const b = node.getBoundingClientRect(); x((e.clientX - b.left - b.width / 2) * reach); y((e.clientY - b.top - b.height / 2) * reach); };
    const leave = () => { x(0); y(0); };
    node.addEventListener("pointermove", move);
    node.addEventListener("pointerleave", leave);
    return () => { node.removeEventListener("pointermove", move); node.removeEventListener("pointerleave", leave); };
  }, [el, reach]);
}

/** The words roll over once when the pointer arrives. */
const Roll = ({ children }: { children: ReactNode }) => <span className="roll"><span>{children}</span><span aria-hidden="true">{children}</span></span>;

export function LinkButton({ children, className = "", ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { children: ReactNode }) {
  const el = useRef<HTMLAnchorElement>(null);
  useLean(el);
  return <a ref={el} className={`button ${className}`} {...rest}><Roll>{children}</Roll></a>;
}
export function Button({ children, className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode }) {
  const el = useRef<HTMLButtonElement>(null);
  useLean(el);
  return <button ref={el} type="button" className={`button ${className}`} {...rest}><Roll>{children}</Roll></button>;
}
