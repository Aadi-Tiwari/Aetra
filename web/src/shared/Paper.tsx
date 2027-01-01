import { mainTowns, namesOf, RISK, stillOver, usual } from "./model.ts";
import { about, step, whole } from "./numbers.ts";
import { useOwn, writeOwn } from "./own.ts";
import { type Closure, drive, fromMyStreet } from "./talk.ts";

const minutes = (n: number) => step(n) || "under 1";
const longest = (n: number) => (n < 1.5 ? `${step(n) ? "about" : "under"} 1 minute` : `about ${step(n)} minutes`);

export interface PaperDetails extends Closure {
  /** Missing when this browser can't draw the map. */
  picture: string | null;
  /** How far down the picture the visitor's street is, from 0 to 1. A sheet with a lot of text cuts the map's top and bottom off, but never that street. */
  focus?: number;
}

/** The one printed page a person brings to a hearing. */
export function Paper({ city, closed, result: r, picture, focus, real, street, preview = false, id }: PaperDetails & { preview?: boolean; id?: string }) {
  const own = useOwn(), name = namesOf(city, closed), many = closed.length > 1, { traffic } = city;
  const kind = traffic ? "in usual traffic" : "on empty roads", many5 = r.over(5), far = r.over(RISK), best = city.sites[0];
  /* A street takes a line of the sheet. Long lists give one back, so the map stays large enough to read. */
  const short = street ? 1 : 0, keep = r.towns.length > 8 ? 8 - short : 8, towns = mainTowns(r.towns, keep);
  /* Everyone the list leaves out, and people in places without a name on the map. */
  const others = r.towns.filter((t) => !towns.includes(t)), rest = others.reduce((s, t) => s + t.people, 0), added = others.reduce((s, t) => s + t.added * t.people, 0) / rest;
  /* One town for the whole list goes into its header. A town whose neighborhoods are in the list too stands for the rest of it. */
  const town = towns[0]?.name.split(", ").at(-1) ?? "", one = r.towns.length > 1 && r.towns.every((t) => t.name === town || t.name.endsWith(`, ${town}`)), low = (name: string) => name.replace(/^The /, "the ");
  const place = (name: string) => (towns.some((t) => t.name.endsWith(`, ${name}`)) ? `Other parts of ${low(name)}` : one ? name.replace(`, ${town}`, "") : name);
  const next = r.next.slice(0, r.next.length > 5 - short ? 4 - short : 5), elsewhere = r.people - next.reduce((s, n) => s + n.people, 0);
  const metro = real === "metrosouth", report = metro ? city.routes.find((q) => q.name === "Ingalls Memorial Hospital") : null;
  /* Texas has no estimate of who lacks a reliable ride, and a small closure can leave out everyone without a car. */
  const noCar = r.noCar >= 5, rides = [r.noRide > 0 && `${about(r.noRide)} have no reliable ride`, noCar && `${about(r.noCar)} of the ${whole(r.households)} households have no car`].filter(Boolean).join(", and ");
  const Title = preview ? "p" : "h1", Head = preview ? "p" : "h2";
  return (
    <article className="paper" id={id}>
      <header>
        <Title className="paper-title">
          {real ? `When ${name} closed, ${whole(r.people)} people lost their closest emergency room` : `If ${name} close${many ? "" : "s"}, ${whole(r.people)} people lose their closest emergency room`}
        </Title>
      </header>
      <p className="lead">
        Their average drive {drive(r, !!real)} {kind}. {far > 0 ? `For ${whole(far)} of them it ${real ? "grew" : "would grow"} by ${RISK} minutes or more, each way. A national study found more heart attack deaths from that point (Shen and Hsia, 2016).` : many5 > 0 ? `For ${whole(many5)} of them it ${real ? "grew" : "would grow"} by 5 minutes or more, each way.` : `In the area that ${real ? "lost" : "loses"} the most, it ${real ? "grew" : "would grow"} by ${longest(r.most)}, each way.`}
        {real === "west-suburban" && " It has taken no emergency patients since March 25, 2026."}
      </p>
      {street && <p className="mine" data-part="street">{fromMyStreet(street, !!real)}</p>}
      {picture && <figure data-part="map">
        <img src={picture} alt="Map of the streets that end up farther from an emergency room" style={focus === undefined ? undefined : { objectPosition: `50% ${focus * 100}%` }} />
        <figcaption>Red streets are farther from an emergency room than before. Darker red means more minutes added. Gray streets do not change.</figcaption>
      </figure>}
      <div className="two">
        <section data-part="towns">
          <Head className="paper-head">Who {real ? "was" : "would be"} affected</Head>
          <table>
            <thead><tr><th>{one ? `Where in ${low(town)}` : "Where they live"}</th><th>People</th><th>Average minutes added</th></tr></thead>
            <tbody>
              {towns.map((t) => <tr key={t.name}><td>{place(t.name)}</td><td>{whole(t.people)}</td><td>{minutes(t.added)}</td></tr>)}
              {rest > 0 && <tr><td>Other areas</td><td>{whole(rest)}</td><td>{minutes(added)}</td></tr>}
            </tbody>
          </table>
        </section>
        <div>
          <section data-part="next">
            <Head className="paper-head">Where they {real ? "had" : "would have"} to go instead</Head>
            <table>
              <thead><tr><th>Next closest emergency room</th><th>People</th></tr></thead>
              <tbody>
                {next.map((n) => <tr key={n.name}><td>{n.name}</td><td>{whole(n.people)}</td></tr>)}
                {elsewhere > 0 && <tr><td>Other hospitals</td><td>{whole(elsewhere)}</td></tr>}
              </tbody>
            </table>
          </section>
          {r.heart > 0 && <section data-part="health">
            <Head className="paper-head">Who may need emergency care there</Head>
            <p>About {about(r.heart)} adults have heart disease, {about(r.stroke)} have had a stroke and {about(r.asthma)} have asthma.{rides && ` About ${rides}.`}</p>
          </section>}
        </div>
      </div>
      <section data-part="ask">
        <Head className="paper-head">Questions to ask</Head>
        <ol>
          <li>{report && traffic ? `The state's report says ${report.state_minutes} minutes to Ingalls. Usual traffic takes about ${Math.round(usual(traffic, report.clear_minutes))}. Did it assume empty roads?` : real === "west-suburban" ? "Illinois limits a temporary closure to one year. Will emergency care be back by late March 2027?" : city.key === "chicago" ? "Do the drive times in the application assume empty roads?" : "What drive times does the hospital use, and do they assume empty roads?"}</li>
          <li>Has {r.next[0].name} agreed in writing to take more emergency patients, and how many?</li>
          <li>Which hospital will take heart attack and stroke patients, and how many minutes farther is it?</li>
          <li>How will {noCar ? `the roughly ${about(r.noCar)} households` : "people"} without a car get there?</li>
          <li>{metro && !stillOver(city, closed, best, RISK, { traffic }) ? `Could ${best.name} open an emergency center? Nobody would lose ${RISK} minutes or more.` : real ? "Can emergency care reopen at this site before the rest of the hospital does?" : "Will any emergency care stay at this site after the closure?"}</li>
        </ol>
      </section>
      <section data-part="own">
        <Head className="paper-head">In my own words</Head>
        {preview ? <div className="own">{own || "\u00a0"}</div> : <>
          <textarea className="own" rows={2} maxLength={500} value={own} onChange={(e) => writeOwn(e.target.value)} aria-label="In my own words" placeholder="Type one or two sentences about why this matters to you." />
          {/* A text box prints only the lines that it shows. */}
          <div className="own printed" aria-hidden="true">{own}</div>
        </>}
      </section>
      <p className="fine">
        People are 2020 Census counts for {city.county}. Each census tract is one point at its center, so a town's number can include neighbors. {traffic ? `Drive times use Census street data, adjusted with rideshare trips on Chicago's Far South Side and tested on ${whole(traffic.trips)} others (average error ${traffic.error.toFixed(1)} minutes).` : "Drive times use Census street data and assume empty roads, so real drives take longer."} Ambulance speed, trains{city.key === "houston" ? ", hospital crowding and small standalone emergency rooms" : " and hospital crowding"} are not included. Illness{r.noRide > 0 && " and rides"}: CDC PLACES 2025 estimates. Car ownership: American Community Survey 2020 to 2024. {real === "west-suburban" ? "Map: Census street data." : `Map: Overture Maps, © OpenStreetMap contributors, aerial photo from ${city.key === "chicago" ? "Cook County, " : ""}USDA and USGS.`} Made with Aetra.
      </p>
    </article>
  );
}
