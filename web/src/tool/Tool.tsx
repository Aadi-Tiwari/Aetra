import { useCallback, useEffect, useRef, useState } from "react";
import { loadBlueIsland } from "../front/useBlueIsland.ts";
import { gsap } from "../shared/gsap.ts";
import { canDraw3D } from "../shared/hooks.ts";
import { indexOf, namesOf, outcome, RISK, withParts } from "../shared/model.ts";
import { asset, MOTION, page } from "../shared/motion.ts";
import { whole } from "../shared/numbers.ts";
import type { PaperDetails } from "../shared/Paper.tsx";
import { average } from "../shared/talk.ts";
import { WEST, west, westResult } from "../shared/west.ts";
import { Button } from "../ui/Button.tsx";
import { Cursor } from "../ui/Cursor.tsx";
import { Curtain } from "../ui/Curtain.tsx";
import { Sign } from "../ui/Sign.tsx";
import { Sound } from "../ui/Sound.tsx";
import { Words } from "../ui/Words.tsx";
import { Atlas, type Spot } from "./Atlas.ts";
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
/** The address that opens the map with MetroSouth closed, ready for a street to be picked. */
const METRO = "#metrosouth";
const BROKEN = "The map did not load. Reload the page to try again.";
const wanted = (now: CityKey = "chicago"): CityKey => { const name = location.hash.slice(1); return isCity(name) ? name : !name || location.hash === METRO ? "chicago" : now; };

/** What if your hospital closed? One hospital at a time, in five cities. */
export function Tool() {
  const canvas = useRef<HTMLCanvasElement>(null), tags = useRef<HTMLDivElement>(null), pad = useRef<HTMLDivElement>(null);
  const [atlas, setAtlas] = useState<Atlas | null>(null), [key, setKey] = useState(() => wanted()), [shown, setShown] = useState<CityKey | null>(null);
  const [chosen, setChosen] = useState(-1), [closed, setClosed] = useState(false), [news, setNews] = useState<{ key: CityKey; text: string } | null>(null), [under, setUnder] = useState(""), [sheet, setSheet] = useState<PaperDetails | null>(null);
  const [mine, setMine] = useState<Spot | null>(null), [missed, setMissed] = useState(false), toMetro = useRef(false);

  /** Shows what MetroSouth's closure did, now or as soon as its city has loaded. */
  const showMetro = useCallback((a: Atlas) => {
    toMetro.current = true;
    if (a.key !== "chicago" || !a.ready || !a.city) return setKey("chicago");
    const metro = indexOf(a.city, "metrosouth");
    toMetro.current = false;
    a.choose(metro);
    a.close([metro], metro);
    setChosen(metro);
    setClosed(true);
  }, []);

  useEffect(() => {
    if (!tags.current || !pad.current) return;
    const quality = Number(params.get("quality")) || (innerWidth <= 820 || (navigator.hardwareConcurrency ?? 8) <= 4 ? 0.5 : 1);
    const a = window.atlas = new Atlas(canDraw3D() ? canvas.current : null, tags.current, quality), stop = a.dragging(pad.current);
    a.onUnder = setUnder;
    a.onMine = setMine;
    a.onMiss = setMissed;
    setAtlas(a);
    const size = () => a.resize(), route = () => {
      if (isCity(location.hash.slice(1))) toMetro.current = false;
      setKey(wanted);
      if (location.hash === METRO) showMetro(a);
      /* The back button also leaves a page. */
      const at = location.hash;
      if (READY[at]) void READY[at]().then((ready) => { if (location.hash === at) setSheet(ready); }); else setSheet(null);
    };
    /* A page that is ready to print does not wait for the map behind it. */
    route();
    gsap.ticker.add(a.tick);
    addEventListener("resize", size);
    addEventListener("hashchange", route);
    return () => { stop(); gsap.ticker.remove(a.tick); removeEventListener("resize", size); removeEventListener("hashchange", route); };
  }, [showMetro]);

  useEffect(() => {
    if (!atlas) return;
    let live = true;
    atlas.open(key, (p) => { if (live) setNews({ key, text: `Loading the map, ${Math.round(p * 100)}%` }); }).then((ok) => {
      if (!live || !ok) return;
      setClosed(false);
      setChosen(atlas.chosen);
      setShown(key);
      if (toMetro.current) showMetro(atlas);
      window.ready = true;
    }, () => {
      if (!live) return;
      /* The other files still arrive, and their progress would take the place of this message. */
      live = false;
      setNews({ key, text: BROKEN });
    });
    /* The answer leaves with its city, so it is not worked out again with the next city's hospitals. */
    return () => { live = false; setShown(null); };
  }, [atlas, key, showMetro]);

  /* On a phone the row of cities is wider than the screen. */
  useEffect(() => { document.querySelector("#cities [aria-checked=true]")?.scrollIntoView({ block: "nearest", inline: "center" }); }, [key]);

  const choose = useCallback((index: number) => { setClosed(false); setChosen(index); atlas?.choose(index); }, [atlas]);
  useEffect(() => atlas?.whenPicked(choose), [atlas, choose]);
  const city = shown === key ? atlas?.city ?? null : null, list = city ? withParts(city, chosen) : [];
  const shut = (on: boolean) => {
    setClosed(on);
    atlas?.close(on ? list : [], on ? chosen : undefined);
    /* The button that was pressed is gone, so the keyboard continues from the one that took its place. */
    requestAnimationFrame(() => document.querySelector<HTMLElement>(on ? "#tool-page" : "#close")?.focus({ preventScroll: true }));
  };

  const note = shown === key ? "" : news?.key === key ? news.text : "Loading the map";
  const traffic = city?.traffic ?? null, gone = city && atlas ? atlas.gone() : [];
  const result = city && closed ? outcome(city, list, { gone, traffic }) : null, close = useCallback((old: PaperDetails) => setSheet((now) => (now === old ? null : now)), []);
  const hospitals = city && atlas ? [...atlas.hospitals].sort((a, b) => a.name.localeCompare(b.name)) : [];
  /** MetroSouth's closure happened, so it is told in the past tense. */
  const real = city?.hospitals[chosen]?.id === "metrosouth", street = city && mine ? atlas?.street(mine) ?? null : null;
  const print = () => { if (city && result && atlas) setSheet({ city, closed: list, result, street, ...atlas.snapshot(list, result), ...(real && { real: "metrosouth" }) }); };
  const [before, after] = result ? average(result) : [], was = Math.round(street?.before ?? 0), now = Math.round(street?.after ?? 0);
  const mins = (n: number) => `${n} minute${n === 1 ? "" : "s"}`;
  /** From the page back to the map, with the same hospital closed. Only West Suburban has no map. */
  const pick = !atlas?.world || !sheet || sheet.street || sheet.real === "west-suburban" ? undefined : () => {
    setSheet(null);
    if (sheet.real && !(real && closed)) showMetro(atlas);
    requestAnimationFrame(() => pad.current?.focus({ preventScroll: true }));
  };
  return (
    <div className="page dark">
      <a className="skip" href="#ask">Skip to the hospitals</a>
      {atlas && !atlas.world && <img className="still" src={asset(`cities/${key}.webp`)} alt="" />}
      <canvas className="world" ref={canvas} aria-hidden="true" data-motion={MOTION} />
      <div className="veil" />
      <div id="drag" ref={pad} {...(atlas?.world ? { role: "application", tabIndex: 0, "aria-label": "Map. Move it with the arrow keys, zoom with plus and minus, and press Enter to pick the street in the middle." } : { "aria-hidden": true })} />
      <div className="tags" ref={tags} aria-hidden="true" />
      <header className="top" data-words>
        <a className="name" href={page("")}><Sign /><span>Aetra</span></a>
        <Choices id="cities" label="City" value={key} options={CITIES.map(([value, content]) => ({ value, content }))} onPick={(id) => { location.hash = id; }} />
        <Sound />
      </header>
      <main>
        <div className="ask" id="ask" tabIndex={-1} data-words>
          {result
            ? <Words as="h1" key={`after-${chosen}`} play>{`${whole(result.people)} people ${real ? "lost" : "lose"} their closest emergency room`}</Words>
            : <Words as="h1" key={key} play>What if your hospital closed?</Words>}
          <p id="tool-status" role="status">{note}</p>
          {city && (
            <>
              {result
                ? <p id="result">{before === after ? `Their average drive ${real ? "stayed" : "stays"} at about ${after} minutes` : `Their average drive ${real ? "went" : "goes"} from ${before} to ${after} minutes`} {traffic ? "in usual traffic" : "on empty roads"}.{result.over(RISK) > 0 && <> For {whole(result.over(RISK))} of them it {real ? "grew" : "grows"} by {RISK} minutes or more, and a <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC5297408/">national study</a> found more heart attack deaths from that point.</>}{list.length > 1 && ` ${namesOf(city, list.slice(1))} is part of this hospital, so it closes too.`}</p>
                : <p>{atlas?.world ? "Pick one and close it. Every street that turns red is farther from an emergency room." : "Pick one and close it to see who would be farther from an emergency room."}</p>}
              {atlas?.world && (
                <p id="street" role="status">{missed && `There are no drive times for that spot. Only streets in ${city.county} have them. `}{street
                  ? <>{!result ? `Your street: about ${mins(now)} to ${street.next}.` : now > was ? `Your street: ${mins(was)} before, ${now} after, to ${street.next}.` : `Your street: about ${mins(now)}, the same as before.`} <button className="plain" type="button" id="unmark" onClick={() => atlas.mark(null)}>Remove it</button></>
                  : result && !missed && "Pick your street on the map to put your own minutes on the hearing page."}</p>
              )}
              <select id="hospitals" aria-label="Hospital" value={chosen} onChange={(e) => choose(Number(e.target.value))}>
                {hospitals.map((h) => <option key={h.id} value={h.index}>{h.name}</option>)}
              </select>
              <p className="actions">
                {result
                  ? <><Button key="page" id="tool-page" onClick={print}>Make the hearing page</Button><button className="plain" type="button" id="reopen" onClick={() => shut(false)}>Open it again</button></>
                  : <Button key="close" id="close" className="stop" onClick={() => shut(true)}>{real ? "Show what its closure did" : "Close this hospital"}</Button>}
              </p>
              <p className="small">
                {traffic ? "Minutes are for usual traffic." : "Minutes are for empty roads, so real drives take longer."}{` Only people in ${city.county} are counted.`}
                {key === "chicago" && <> MetroSouth closed in 2019, so it only counts as open when you pick it. West Suburban closed in 2026. <a href="#west" onClick={() => { /* The address does not change a second time. */ if (location.hash === "#west") void READY["#west"]().then(setSheet); }}>Open its hearing page</a>.</>}
                {key === "houston" && " Small standalone emergency rooms are not shown."}
                {!atlas?.world && " Your browser cannot draw the 3D map, so the picture is only an example."}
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
      {sheet && <Sheet details={sheet} onClose={close} onPick={pick} />}
      <Cursor text={under} />
      <Curtain ready={atlas !== null} />
    </div>
  );
}
