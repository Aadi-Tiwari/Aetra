import { useCallback, useEffect, useRef, useState } from "react";
import { loadBlueIsland } from "../front/useBlueIsland.ts";
import { gsap } from "../shared/gsap.ts";
import { canDraw3D } from "../shared/hooks.ts";
import { hospitalsInView, MOST_CLOSED, namesOf, outcome, RISK } from "../shared/model.ts";
import { asset, MOTION, page } from "../shared/motion.ts";
import { about, whole } from "../shared/numbers.ts";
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
const wanted = (): CityKey => { const name = location.hash.slice(1); return isCity(name) ? name : "chicago"; };

/** Close any hospital in five cities. */
export function Tool() {
  const canvas = useRef<HTMLCanvasElement>(null), tags = useRef<HTMLDivElement>(null), pad = useRef<HTMLDivElement>(null);
  const [atlas, setAtlas] = useState<Atlas | null>(null), [key, setKey] = useState(wanted), [shown, setShown] = useState<CityKey | null>(null);
  const [closed, setClosed] = useState<number[]>([]), [news, setNews] = useState<{ key: CityKey; text: string } | null>(null), [under, setUnder] = useState(""), [sheet, setSheet] = useState<PaperDetails | null>(null);

  useEffect(() => {
    if (!tags.current || !pad.current) return;
    const quality = Number(params.get("quality")) || (innerWidth <= 820 || (navigator.hardwareConcurrency ?? 8) <= 4 ? 0.5 : 1);
    const a = window.atlas = new Atlas(canDraw3D() ? canvas.current : null, tags.current, quality), stop = a.dragging(pad.current);
    a.onUnder = setUnder;
    setAtlas(a);
    const size = () => a.resize(), route = () => { setKey(wanted()); void READY[location.hash]?.().then(setSheet); };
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
      setClosed([]);
      setShown(key);
      window.ready = true;
    }, () => { if (live) setNews({ key, text: "The map did not load. Reload the page to try again." }); });
    return () => { live = false; };
  }, [atlas, key]);

  const change = useCallback((list: number[], last?: number) => { setClosed(list); atlas?.close(list, last); }, [atlas]);
  const toggle = useCallback((index: number) => {
    if (!atlas) return;
    const now = atlas.closed, limit = MOST_CLOSED - atlas.gone().length;
    if (now.includes(index)) change(now.filter((i) => i !== index)); else change([...now, index].slice(-limit), index);
  }, [atlas, change]);
  useEffect(() => atlas?.whenPicked(toggle), [atlas, toggle]);

  const note = shown === key ? "" : news?.key === key ? news.text : "Loading the map";
  const city = shown === key ? atlas?.city ?? null : null, traffic = city?.traffic ?? null, gone = city && atlas ? atlas.gone() : [];
  const result = city && closed.length ? outcome(city, closed, { gone, traffic }) : null, close = useCallback(() => setSheet(null), []);
  const print = () => { if (city && result && atlas) setSheet({ city, closed, result, picture: atlas.snapshot(closed, result) }); };
  return (
    <div /* The still pictures show the cities at night. */ className={atlas && (result || !atlas.world) ? "page dark" : "page"}>
      <a className="skip" href="#hospitals">Skip to the hospitals</a>
      {atlas && !atlas.world && <img className="still" src={asset(`cities/${key}.webp`)} alt="" />}
      <canvas className="world" ref={canvas} aria-hidden="true" data-motion={MOTION} />
      <div id="drag" ref={pad} aria-hidden="true" />
      <div className="tags" ref={tags} aria-hidden="true" />
      <header className="top" data-words>
        <a className="name" href={page("")}><Sign /><span>Aetra</span></a>
        <Choices id="cities" label="City" value={key} options={CITIES.map(([value, content]) => ({ value, content }))} onPick={(id) => { location.hash = id; }} />
        <Sound />
      </header>
      <main>
        <div className="panel" data-words>
          {result && city
            ? <Words as="h1" key={closed.join()} play>{`${whole(result.people)} people lose their closest emergency room`}</Words>
            : <Words as="h1" key={key} play>Which hospital closes?</Words>}
          <p id="tool-status" role="status">{note}</p>
          {result && city && (
            <div id="result">
              <p>Without {namesOf(city, closed)}, their average drive goes from {result.before.toFixed(0)} to {result.after.toFixed(0)} minutes {traffic ? "in usual traffic" : "on empty roads"}. The longest increase is {result.most.toFixed(0)} minutes.</p>
              {result.over(RISK) > 0 && <p>{whole(result.over(RISK))} of them lose {RISK} minutes or more. A national study found more heart attack deaths from that point.</p>}
              <p>About {about(result.heart)} adults there have heart disease and {about(result.stroke)} have had a stroke. About {about(result.noRide)} have no reliable ride.</p>
              <ul className="then" aria-label="Next closest hospitals">
                {result.next.slice(0, 4).map((n) => <li key={n.name} style={{ "--share": n.share } as React.CSSProperties}><span>{n.name}</span><b>{whole(n.people)}</b><i /></li>)}
              </ul>
              <p className="actions"><Button id="tool-page" onClick={print}>Make the hearing page</Button><button className="plain" type="button" id="reopen" onClick={() => change([])}>Reopen all</button></p>
            </div>
          )}
          {city && (
            <>
              <p id="hospital-title">{result ? "Emergency hospitals on this map" : `Pick a hospital here or on the map, up to ${MOST_CLOSED - gone.length}. The number is how many people have it as their closest.`}</p>
              <div id="hospitals" role="group" aria-labelledby="hospital-title" tabIndex={-1}>
                {hospitalsInView(city, gone).filter((h) => h.people).map((h) => {
                  const shut = closed.includes(h.index);
                  return <button key={h.id} type="button" aria-pressed={shut} onClick={() => toggle(h.index)}><span>{h.name}</span><em>{shut ? "Closed" : whole(h.people)}</em></button>;
                })}
              </div>
              <p className="small">
                {traffic ? `Minutes are for usual traffic, checked against ${whole(traffic.trips)} real trips. MetroSouth is already closed on this map. ` : "Minutes are for empty roads. Real drives take longer, and we have only checked traffic in Chicago."}
                {key === "chicago" && <>West Suburban in Oak Park closed in 2026 and is off this map. <a href="#west">Open its hearing page</a>.</>}
                {key === "houston" && " This map counts full-service general hospitals. Texas also has many small standalone emergency rooms, which are not shown."}
              </p>
            </>
          )}
        </div>
      </main>
      {atlas?.world && (
        <div className="zoom">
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
