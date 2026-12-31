import { useLayoutEffect, useRef, useState } from "react";
import { gsap, useGSAP } from "../shared/gsap.ts";
import { useNear } from "../shared/hooks.ts";
import { asset, MOTION, page } from "../shared/motion.ts";
import { OWN_WORDS, Paper } from "../shared/Paper.tsx";
import { LinkButton } from "../ui/Button.tsx";
import { Words } from "../ui/Words.tsx";
import { useBlueIsland } from "./useBlueIsland.ts";

const PARTS = [["", "Whole page"], ["map", "The map"], ["towns", "Who lost time"], ["next", "Where they go"], ["ask", "Questions to ask"], ["own", "Your words"]] as const;
type Part = (typeof PARTS)[number][0];

/** The real page for the hearing. It slides out of the slot as you scroll, tilts with the pointer, and takes your sentence as you type. */
export function Hearing() {
  const box = useRef<HTMLElement>(null), frame = useRef<HTMLDivElement>(null), sheet = useRef<HTMLDivElement>(null), tilt = useRef<HTMLDivElement>(null);
  const blue = useBlueIsland(useNear(box, "1200px", true));
  const [part, setPart] = useState<Part>(""), [own, setOwn] = useState(() => sessionStorage.getItem(OWN_WORDS) ?? "");

  useLayoutEffect(() => {
    const place = (seconds: number) => {
      const f = frame.current, s = sheet.current, paper = s?.firstElementChild as HTMLElement | null;
      if (!f || !s || !paper) return;
      const target = part ? paper.querySelector<HTMLElement>(`[data-part=${part}]`) : null, w = f.clientWidth, h = f.clientHeight;
      let scale = Math.min(w / paper.offsetWidth, h / paper.offsetHeight), x = (w - paper.offsetWidth * scale) / 2, y = 0;
      if (target) {
        /* Offsets ignore the current zoom, so this also works halfway through a move. */
        scale = Math.min(2.1, (w * 0.94) / target.offsetWidth, (h * 0.9) / target.offsetHeight);
        x = Math.min(0, Math.max(w - paper.offsetWidth * scale, w / 2 - (target.offsetLeft + target.offsetWidth / 2) * scale));
        y = Math.min(0, Math.max(h - paper.offsetHeight * scale, h / 2 - (target.offsetTop + target.offsetHeight / 2) * scale));
      }
      gsap.to(s, { x, y, scale, duration: seconds, ease: "expo.inOut", overwrite: true });
      paper.dataset.zoom = part;
    };
    place(MOTION ? 1 : 0);
    const watch = new ResizeObserver(() => place(0));
    if (frame.current) watch.observe(frame.current);
    return () => watch.disconnect();
  }, [part, blue]);

  useGSAP(() => {
    if (!MOTION || !blue) return;
    gsap.fromTo(tilt.current, { yPercent: -104, rotationX: 24 }, { yPercent: 0, rotationX: 0, ease: "none", scrollTrigger: { trigger: frame.current, start: "top 78%", end: "top 12%", scrub: 0.4, invalidateOnRefresh: true } });
  }, { scope: box, dependencies: [blue], revertOnUpdate: true });

  const lean = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!MOTION || e.pointerType !== "mouse") return;
    const b = e.currentTarget.getBoundingClientRect();
    gsap.to(sheet.current, { rotationY: ((e.clientX - b.left) / b.width - 0.5) * 9, rotationX: -((e.clientY - b.top) / b.height - 0.5) * 7, duration: 0.6, ease: "power2.out" });
  };
  const write = (text: string) => { setOwn(text); sessionStorage.setItem(OWN_WORDS, text); };
  return (
    <section className="solid hearing" data-scene="hearing" id="hearing" ref={box} aria-labelledby="hearing-title">
      <div className="text">
        <Words id="hearing-title">Bring one page to the hearing</Words>
        <p>In Illinois, the public can ask for a hearing when a hospital applies to close. At MetroSouth's, each speaker was asked to keep to three minutes.</p>
        <div className="parts" role="group" aria-label="Look closer at the page">
          {PARTS.map(([id, text]) => <button key={id} type="button" aria-pressed={part === id} onClick={() => setPart(id)}>{text}</button>)}
        </div>
        <label className="own-words"><span>Write a sentence of your own and watch it land on the page</span>
          <textarea id="own" rows={2} maxLength={180} value={own} onFocus={() => setPart("own")} onChange={(e) => write(e.target.value)} placeholder="Why does this matter to you?" />
        </label>
        <p className="actions"><LinkButton href={page("try.html#page")}>Open the page</LinkButton></p>
      </div>
      <div className="slot" ref={frame} aria-hidden="true" onPointerMove={lean} onPointerLeave={() => gsap.to(sheet.current, { rotationX: 0, rotationY: 0, duration: 0.8, ease: "elastic.out(1, 0.5)" })}>
        <div ref={tilt} className="feed"><div ref={sheet}>{blue && <Paper city={blue.city} closed={[blue.metro]} result={blue.result} picture={asset("metrosouth-map.webp")} metro preview own={own} />}</div></div>
      </div>
    </section>
  );
}
