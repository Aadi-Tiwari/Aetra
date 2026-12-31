import { useRef } from "react";
import { gsap, SplitText, useGSAP } from "../shared/gsap.ts";
import { MOTION } from "../shared/motion.ts";

/** Pinned words start once they begin to fade in, the others when they come into view. */
const start = (el: HTMLElement | null) => {
  const scene = el?.closest(".scene");
  return scene ? { trigger: scene, start: () => `top ${parseFloat(getComputedStyle(scene).scrollMarginTop) * 0.3}px` } : { trigger: el, start: "top 86%" };
};

/** A heading that comes up line by line. `when` holds it back until something is ready, `play` starts it right away instead of on scroll. */
export function Words({ as: Tag = "h2", children, id, className, when = true, play = false }: { as?: "h1" | "h2" | "p"; children: string; id?: string; className?: string; when?: boolean; play?: boolean }) {
  const el = useRef<HTMLHeadingElement>(null);
  useGSAP(() => {
    if (!MOTION || !el.current || !when) return;
    SplitText.create(el.current, {
      type: "lines", mask: "lines", linesClass: "line", autoSplit: true,
      onSplit: (self) => gsap.from(self.lines, {
        yPercent: 112, rotate: 2.5, transformOrigin: "0% 100%", duration: 1.05, stagger: 0.09, ease: "expo.out",
        ...(play ? {} : { scrollTrigger: { ...start(el.current), toggleActions: "play none none reverse" } }),
      }),
    });
  }, { dependencies: [when, children], revertOnUpdate: true });
  return <Tag ref={el} id={id} className={className} style={when ? undefined : { visibility: "hidden" }}>{children}</Tag>;
}
