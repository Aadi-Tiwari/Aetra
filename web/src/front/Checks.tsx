import { useCallback, useEffect, useRef, useState } from "react";
import { useLoaded, useNear } from "../shared/hooks.ts";
import { json } from "../shared/load.ts";
import { usual } from "../shared/model.ts";
import { Words } from "../ui/Words.tsx";
import { useBlueIsland } from "./useBlueIsland.ts";

type Point = [estimate: number, real: number];
const MOST = 42, LAST = 40, CLOSE = 3, LOW = 8, HIGH = 28;
const load = () => json<{ points: Point[] }>("trips.json").then((f) => f.points);
const COLOURS = { grid: "#22405a", text: "#a9c3d8", dot: "#6db3ff", miss: "#ff6a5a", line: "#ffffff" };
const at = (m: number) => (m - LOW) / (HIGH - LOW), short = (name: string) => name.replace(" Hospital", "").replace(" Medical Center", "").replace("Advocate ", "");

/** Every test route as a dot: our estimate across, the real average trip up. Routes that were far off stand out. */
function draw(canvas: HTMLCanvasElement, points: Point[], chosen: number) {
  const pen = canvas.getContext("2d");
  if (!pen) return [];
  const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  pen.setTransform(dpr, 0, 0, dpr, 0, 0);
  pen.clearRect(0, 0, w, h);
  const left = 34, right = w - 8, top = 10, bottom = h - 30, x = (v: number) => left + (v / MOST) * (right - left), y = (v: number) => bottom - (v / MOST) * (bottom - top);
  const spots = points.map(([e, r]) => [x(e), y(r)] as const);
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
    points.forEach(([e, real], i) => { if (Math.abs(e - real) > CLOSE !== off) return; pen.beginPath(); pen.arc(spots[i][0], spots[i][1], r, 0, 7); pen.fill(); });
  };
  dots(false, COLOURS.dot, 0.5, 2.7);
  dots(true, COLOURS.miss, 0.85, 3);
  pen.globalAlpha = 1;
  pen.strokeStyle = COLOURS.line;
  pen.lineWidth = 2;
  pen.beginPath(); pen.moveTo(x(0), y(0)); pen.lineTo(x(MOST), y(MOST)); pen.stroke();
  if (chosen >= 0) { const [cx, cy] = spots[chosen]; pen.beginPath(); pen.moveTo(cx, y(points[chosen][0])); pen.lineTo(cx, cy); pen.stroke(); pen.beginPath(); pen.arc(cx, cy, 7, 0, 7); pen.stroke(); }
  return spots;
}

function Trips() {
  const canvas = useRef<HTMLCanvasElement>(null), spots = useRef<(readonly [number, number])[]>([]), points = useLoaded(load, true), [chosen, setChosen] = useState(-1);
  const paint = useCallback(() => { if (canvas.current && points) spots.current = draw(canvas.current, points, chosen); }, [points, chosen]);
  useEffect(() => {
    void document.fonts.ready.then(paint);
    addEventListener("resize", paint);
    return () => removeEventListener("resize", paint);
  }, [paint]);
  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const b = e.currentTarget.getBoundingClientRect(), mx = e.clientX - b.left, my = e.clientY - b.top;
    let best = -1, near = 24;
    spots.current.forEach(([px, py], i) => { const d = Math.hypot(px - mx, py - my); if (d < near) { near = d; best = i; } });
    setChosen(best);
  };
  return (
    <>
      <canvas ref={canvas} role="img" aria-label="Scatter chart. The dots follow the perfect-estimate line closely up to about 20 minutes. Longer trips are further off." onPointerMove={point} onPointerDown={point} onPointerLeave={() => setChosen(-1)} />
      <p className="read">{points && chosen >= 0 ? `We estimated ${points[chosen][0].toFixed(0)} minutes. Real trips took ${points[chosen][1].toFixed(0)}.` : "Point at a dot, or tap one, to see its minutes."}</p>
      <figcaption>Up: minutes the trips really took. Across: minutes we estimated. Each dot is one of 1,919 routes. Red ones were off by more than 3 minutes.</figcaption>
    </>
  );
}

/** Where the state's own drive times fall short, and how ours were tested. */
export function Checks() {
  const box = useRef<HTMLElement>(null), blue = useBlueIsland(useNear(box, "900px", true)), [test, setTest] = useState(false);
  const traffic = blue?.city.traffic, routes = blue?.city.routes ?? [], [first] = routes, real = traffic && first ? Math.round(usual(traffic, first.clear_minutes)) : null;
  return (
    <section className="solid night checks" data-scene="checks" id="checks" ref={box} aria-labelledby="checks-title">
      <div className="text">
        {/* The key makes it a new heading once the numbers are in. A split heading would put its old words back. */}
        <Words key={real} id="checks-title">{real ? `The state's report said ${first.state_minutes} minutes. It takes about ${real}.` : "The state's report left minutes out"}</Words>
        <p>That is the drive from MetroSouth to Ingalls, the next hospital south. The report's number matches our map with no other cars on the road. All eight drives it lists take longer in usual traffic.</p>
        <p>We tested our times on <strong>26,194</strong> later rideshare trips the map had never seen. They were off by <strong>1.9 minutes</strong> on average, and within 3 minutes on 80% of routes.</p>
        <div className="switch" role="group" aria-label="Chart">
          <button type="button" aria-pressed={!test} onClick={() => setTest(false)}>The report's eight drives</button>
          <button type="button" aria-pressed={test} onClick={() => setTest(true)}>Our test</button>
        </div>
      </div>
      <figure>
        {test ? <Trips /> : traffic && (
          <>
            <ul className="eight">
              {routes.map((r) => {
                const m = usual(traffic, r.clear_minutes);
                return <li key={r.name} style={{ "--from": at(r.state_minutes), "--to": at(m) } as React.CSSProperties}><span>{short(r.name)}</span><i /><b>{r.state_minutes}</b><b className="real">{Math.round(m)}</b></li>;
              })}
            </ul>
            <figcaption>Minutes from MetroSouth to each hospital. White is the state's report, red is usual traffic on our map.</figcaption>
          </>
        )}
      </figure>
    </section>
  );
}
