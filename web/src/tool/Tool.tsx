import { useCallback, useEffect, useRef, useState } from "react";
import { loadBlueIsland } from "../front/useBlueIsland.ts";
import { gsap } from "../shared/gsap.ts";
import { canDraw3D } from "../shared/hooks.ts";
import { outcome, RISK } from "../shared/model.ts";
import { asset, MOTION, page } from "../shared/motion.ts";
import { whole } from "../shared/numbers.ts";
import type { PaperDetails } from "../shared/Paper.tsx";
import { WEST, west, westResult } from "../shared/west.ts";
import { Button } from "../ui/Button.tsx";
import { Cursor } from "../ui/Cursor.tsx";
import { Curtain } from "../ui/Curtain.tsx";
import { Sign } from "../ui/Sign.tsx";
import { Sound } from "../ui/Sound.tsx";
import { Words } from "../ui/Words.tsx";
import { Atlas } from "./Atlas.ts";
import { Choices } from "./Choices.tsx";
import { CITIES, type CityKey, isCity } from "./cities.ts";
import { Sheet } from "./Sheet.tsx";

declare global { interface Window { atlas?: Atlas; ready?: boolean } }

const params = new URLSearchParams(location.search);
/** Pages that are ready to print, by the end of their address. The front page links straight to them. */
const READY: Record<string, () => Promise<PaperDetails>> = {
  "#page": () => loadBlueIsland().then(({ city, metro, result }) => ({ city, closed: [metro], result, picture: asset("metrosouth-map.webp"), real: "metrosouth" })),
  "#west": () => Promise.resolve({ city: west, closed: [WEST], result: westResult, picture: asset("west-suburban-map.webp"), real: "west-suburban" }),
};
const wanted = (now: CityKey = "chicago"): CityKey => { const name = location.hash.slice(1); return isCity(name) ? name : now; };

/** What if your hospital closed? One hospital at a time, in five cities. */
export function Tool() {
  const canvas = useRef<HTMLCanvasElement>(null), tags = useRef<HTMLDivElement>(null), pad = useRef<HTMLDivElement>(null);
  const [atlas, setAtlas] = useState<Atlas | null>(null), [key, setKey] = useState(() => wanted()), [shown, setShown] = useState<CityKey | null>(null);
  const [chosen, setChosen] = useState(-1), [closed, setClosed] = useState(false), [news, setNews] = useState<{ key: CityKey; text: string } | null>(null), [under, setUnder] = useState(""), [sheet, setSheet] = useState<PaperDetails | null>(null);

  useEffect(() => {
    if (!tags.current || !pad.current) return;
    const quality = Number(params.get("quality")) || (innerWidth <= 820 || (navigator.hardwareConcurrency ?? 8) <= 4 ? 0.5 : 1);
    const a = window.atlas = new Atlas(canDraw3D() ? canvas.current : null, tags.current, quality), stop = a.dragging(pad.current);
    a.onUnder = setUnder;
    setAtlas(a);
    const size = () => a.resize(), route = () => { setKey(wanted); void READY[location.hash]?.().then(setSheet); };
    /* A page that is ready to print does not wait for the map behind it. */
    route();
    gsap.ticker.add(a.tick);
    addEventListener("resize", size);
    addEventListener("hashchange", route);
    return () => { stop(); gsap.ticker.remove(a.tick); removeEventListener("resize", size); removeEventListener("hashchange", route); };
  }, []);

  useEffect(() => {
    if (!atlas) return;
    let live = true;
    atlas.open(key, (p) => { if (live) setNews({ key, text: `Loading the map, ${Math.round(p * 100)}%` }); }).then((ok) => {
      if (!live || !ok) return;
      setClosed(false);
      setChosen(atlas.chosen);
      setShown(key);
      window.ready = true;
    }, () => { if (live) setNews({ key, text: "The map did not load. Reload the page to try again." }); });
    return () => { live = false; };
  }, [atlas, key]);

  /* On a phone the row of cities is wider than the screen. */
  useEffect(() => { document.querySelector("#cities [aria-checked=true]")?.scrollIntoView({ block: "nearest", inline: "center" }); }, [key]);

  const choose = useCallback((index: number) => { setClosed(false); setChosen(index); atlas?.choose(index); }, [atlas]);
  useEffect(() => atlas?.whenPicked(choose), [atlas, choose]);
  const shut = (on: boolean) => {
    setClosed(on);
    atlas?.close(on ? [chosen] : [], on ? chosen : undefined);
    /* The button that was pressed is gone, so the keyboard continues from the one that took its place. */
    requestAnimationFrame(() => document.querySelector<HTMLElement>(on ? "#tool-page" : "#close")?.focus({ preventScroll: true }));
  };

  const note = shown === key ? "" : news?.key === key ? news.text : "Loading the map";
  const city = shown === key ? atlas?.city ?? null : null, traffic = city?.traffic ?? null, gone = city && atlas ? atlas.gone() : [];
  const result = city && closed ? outcome(city, [chosen], { gone, traffic }) : null, close = useCallback((old: PaperDetails) => setSheet((now) => (now === old ? null : now)), []);
  const hospitals = city && atlas ? [...atlas.hospitals].sort((a, b) => a.name.localeCompare(b.name)) : [];
  const print = () => { if (city && result && atlas) setSheet({ city, closed: [chosen], result, picture: atlas.snapshot([chosen], result) }); };
  const before = result?.before.toFixed(0), after = result?.after.toFixed(0);
  return (
    <div className="page dark">
      <a className="skip" href="#ask">Skip to the hospitals</a>
      {atlas && !atlas.world && <img className="still" src={asset(`cities/${key}.webp`)} alt="" />}
      <canvas className="world" ref={canvas} aria-hidden="true" data-motion={MOTION} />
      <div className="veil" />
      <div id="drag" ref={pad} aria-hidden="true" />
      <div className="tags" ref={tags} aria-hidden="true" />
      <header className="top" data-words>
        <a className="name" href={page("")}><Sign /><span>Aetra</span></a>
        <Choices id="cities" label="City" value={key} options={CITIES.map(([value, content]) => ({ value, content }))} onPick={(id) => { location.hash = id; }} />
        <Sound />
      </header>
      <main>
        <div className="ask" id="ask" tabIndex={-1} data-words>
          {result
            ? <Words as="h1" key="after" play>{`${whole(result.people)} people lose their closest emergency room`}</Words>
            : <Words as="h1" key={key} play>What if your hospital closed?</Words>}
          <p id="tool-status" role="status">{note}</p>
          {city && (
            <>
              {result
                ? <p id="result">{before === after ? `Their average drive stays at about ${after} minutes.` : `Their average drive goes from ${before} to ${after} minutes.`}{result.over(RISK) > 0 && <> For {whole(result.over(RISK))} of them it grows by {RISK} minutes or more, and a <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC5297408/">national study</a> found more heart attack deaths from that point.</>}</p>
                : <p>Pick one and close it. Every street that turns red is farther from an emergency room.</p>}
              <select id="hospitals" aria-label="Hospital" value={chosen} onChange={(e) => choose(Number(e.target.value))}>
                {hospitals.map((h) => <option key={h.id} value={h.index}>{h.name}</option>)}
              </select>
              <p className="actions">
                {result
                  ? <><Button key="page" id="tool-page" onClick={print}>Make the hearing page</Button><button className="plain" type="button" id="reopen" onClick={() => shut(false)}>Open it again</button></>
                  : <Button key="close" id="close" className="stop" onClick={() => shut(true)}>Close this hospital</Button>}
              </p>
              <p className="small">
                {traffic ? "Minutes are for usual traffic. MetroSouth is already closed on this map. " : "Minutes are for empty roads, so real drives take longer."}
                {key === "chicago" && <>West Suburban closed in 2026. <a href="#west">Open its hearing page</a>.</>}
                {key === "houston" && " Small standalone emergency rooms are not shown."}
              </p>
            </>
          )}
        </div>
      </main>
      {atlas?.world && (
        <div className="zoom" data-words>
          <button type="button" aria-label="Zoom in" onClick={() => atlas.zoom(0.7)}>+</button>
          <button type="button" aria-label="Zoom out" onClick={() => atlas.zoom(1.4)}>−</button>
        </div>
      )}
      {sheet && <Sheet details={sheet} onClose={close} />}
      <Cursor text={under} />
      <Curtain ready={shown !== null} />
    </div>
  );
}
