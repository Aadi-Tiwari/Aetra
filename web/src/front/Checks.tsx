import { useCallback, useEffect, useRef, useState } from "react";
import { gsap, useGSAP } from "../shared/gsap.ts";
import { useLoaded, useNear } from "../shared/hooks.ts";
import { json } from "../shared/load.ts";
import { MOTION } from "../shared/motion.ts";
import { clamp } from "../shared/numbers.ts";
import { Words } from "../ui/Words.tsx";

type Point = [estimate: number, real: number];
const MOST = 42, LAST = 40, CLOSE = 3;
const load = () => json<{ points: Point[] }>("trips.json").then((f) => f.points);
const COLOURS = { grid: "#22405a", text: "#a9c3d8", dot: "#6db3ff", miss: "#ff6a5a", line: "#ffffff" };

/** Every test route as a dot: our estimate across, the real average trip up. `run` slides them from a perfect guess to the truth. */
function draw(canvas: HTMLCanvasElement, points: Point[], { run, chosen, misses }: { run: number; chosen: number; misses: boolean }) {
  const pen = canvas.getContext("2d");
  if (!pen) return [];
  const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  pen.setTransform(dpr, 0, 0, dpr, 0, 0);
  pen.clearRect(0, 0, w, h);
  const left = 34, right = w - 8, top = 10, bottom = h - 30, x = (v: number) => left + (v / MOST) * (right - left), y = (v: number) => bottom - (v / MOST) * (bottom - top);
  const at = points.map(([e, r], i) => { const t = clamp(run * 1.5 - ((i * 0.618) % 1) * 0.5), k = 1 - (1 - t) ** 3; return [x(e * Math.min(1, run * 4)), y((e + (r - e) * k) * Math.min(1, run * 4))] as const; });
  pen.font = "500 15px 'Mona Sans Variable', sans-serif";
  pen.lineWidth = 1;
  for (let v = 0; v <= LAST; v += 10) {
    pen.strokeStyle = COLOURS.grid;
    pen.beginPath(); pen.moveTo(left, y(v) + 0.5); pen.lineTo(right, y(v) + 0.5); pen.stroke();
    pen.fillStyle = COLOURS.text;
    pen.textAlign = "right"; pen.fillText(String(v), left - 10, y(v) + 5);
    if (v) { pen.textAlign = "center"; pen.fillText(String(v), x(v), bottom + 22); }
  }
  const dots = (off: boolean, colour: string, alpha: number, r: number) => {
    pen.fillStyle = colour;
    pen.globalAlpha = alpha;
    points.forEach(([e, real], i) => { if (Math.abs(e - real) > CLOSE !== off) return; pen.beginPath(); pen.arc(at[i][0], at[i][1], r, 0, 7); pen.fill(); });
  };
  dots(false, COLOURS.dot, misses ? 0.18 : 0.6, 2.7);
  dots(true, misses ? COLOURS.miss : COLOURS.dot, misses ? 0.95 : 0.6, misses ? 3.2 : 2.7);
  pen.globalAlpha = 1;
  pen.strokeStyle = COLOURS.line;
  pen.lineWidth = 2;
  pen.beginPath(); pen.moveTo(x(0), y(0)); pen.lineTo(x(MOST * Math.min(1, run * 3)), y(MOST * Math.min(1, run * 3))); pen.stroke();
  if (chosen >= 0) { pen.beginPath(); pen.moveTo(at[chosen][0], y(points[chosen][0])); pen.lineTo(at[chosen][0], at[chosen][1]); pen.stroke(); pen.beginPath(); pen.arc(at[chosen][0], at[chosen][1], 7, 0, 7); pen.stroke(); }
  return at;
}

export function Checks() {
  const box = useRef<HTMLElement>(null), canvas = useRef<HTMLCanvasElement>(null), spots = useRef<(readonly [number, number])[]>([]), run = useRef({ v: MOTION ? 0 : 1 });
  const points = useLoaded(load, useNear(box, "900px", true));
  const [chosen, setChosen] = useState(-1), [misses, setMisses] = useState(false);
  const paint = useCallback(() => { if (canvas.current && points) spots.current = draw(canvas.current, points, { run: run.current.v, chosen, misses }); }, [points, chosen, misses]);

  useEffect(() => {
    void document.fonts.ready.then(paint);
    addEventListener("resize", paint);
    return () => removeEventListener("resize", paint);
  }, [paint]);
  useGSAP(() => {
    if (!MOTION || !points) return;
    const paintNow = () => dispatchEvent(new Event("aetra-dots"));
    gsap.to(run.current, { v: 1, ease: "none", onUpdate: paintNow, scrollTrigger: { trigger: canvas.current, start: "top 85%", end: "center 45%", scrub: 0.5 } });
  }, { dependencies: [points] });
  useEffect(() => { addEventListener("aetra-dots", paint); return () => removeEventListener("aetra-dots", paint); }, [paint]);

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const b = e.currentTarget.getBoundingClientRect(), mx = e.clientX - b.left, my = e.clientY - b.top;
    let best = -1, near = 24;
    spots.current.forEach(([px, py], i) => { const d = Math.hypot(px - mx, py - my); if (d < near) { near = d; best = i; } });
    setChosen(best);
  };
  return (
    <section className="solid checks" data-scene="checks" id="checks" ref={box} aria-labelledby="checks-title">
      <div className="text">
        <Words id="checks-title">Checked against 26,194 real trips</Words>
        <p>Two weeks of Chicago rideshare trips showed how much longer real drives take than empty roads. We tested on two later weeks the map had never seen.</p>
        <p>It was off by <strong>1.9 minutes</strong> on average, and within 3 minutes on 80% of routes.</p>
        <p className="actions"><button type="button" className="plain" id="misses" aria-pressed={misses} onClick={() => setMisses(!misses)}>{misses ? "Show all routes" : "Show where it missed"}</button></p>
      </div>
      <figure>
        <canvas ref={canvas} role="img" aria-label="Scatter chart. The dots follow the perfect-estimate line closely from 5 to 35 minutes." onPointerMove={point} onPointerDown={point} onPointerLeave={() => setChosen(-1)} />
        <p className="read">{points && chosen >= 0 ? `We estimated ${points[chosen][0].toFixed(0)} minutes. Real trips took ${points[chosen][1].toFixed(0)}.` : misses ? "Orange routes were off by more than 3 minutes." : "Point at a dot, or tap one, to see its minutes."}</p>
        <figcaption>Up: minutes the trips really took. Across: minutes we estimated. Each dot is one of 1,919 routes, and a dot on the line is a perfect estimate.</figcaption>
      </figure>
    </section>
  );
}
