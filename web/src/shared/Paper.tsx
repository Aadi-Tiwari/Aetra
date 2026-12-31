import { namesOf, RISK, stillOver, usual } from "./model.ts";
import { about, whole } from "./numbers.ts";
import { useOwn, writeOwn } from "./own.ts";
import type { Closure } from "./talk.ts";

const minutes = (n: number) => (n < 0.95 ? "under 1" : `${Math.round(n)}`);

export interface PaperDetails extends Closure { /** Missing when this browser can't draw the map. */ picture: string | null }

/** The one printed page a person brings to a hearing. */
export function Paper({ city, closed, result: r, picture, real, preview = false, id }: PaperDetails & { preview?: boolean; id?: string }) {
  const own = useOwn(), name = namesOf(city, closed), many = closed.length > 1, { traffic } = city;
  const kind = traffic ? "in usual traffic" : "on empty roads", many5 = r.over(5), far = r.over(RISK), best = city.sites[0];
  const towns = r.towns.slice(0, 8), rest = r.towns.slice(8).reduce((s, t) => s + t.people, 0);
  const metro = real === "metrosouth", report = metro ? city.routes.find((q) => q.name === "Ingalls Memorial Hospital") : null;
  const Title = preview ? "p" : "h1", Head = preview ? "p" : "h2";
  return (
    <article className="paper" id={id}>
      <header>
        <Title className="paper-title">
          {real ? `When ${name} closed, ${whole(r.people)} people lost their closest emergency room` : `If ${name} close${many ? "" : "s"}, ${whole(r.people)} people lose their closest emergency room`}
        </Title>
      </header>
      <p className="lead">
        Their average drive {real ? "went" : "would go"} from {Math.round(r.before)} to {Math.round(r.after)} minutes {kind}. {far > 0 ? `For ${whole(far)} of them it ${real ? "grew" : "would grow"} by ${RISK} minutes or more, each way. A national study found more heart attack deaths from that point (Shen and Hsia, 2016).` : many5 > 0 ? `For ${whole(many5)} of them it ${real ? "grew" : "would grow"} by 5 minutes or more, each way.` : `The longest increase ${real ? "was" : "would be"} about ${minutes(r.most)} minutes, each way.`}
        {real === "west-suburban" && " It has taken no emergency patients since March 25, 2026."}
      </p>
      {picture && <figure data-part="map">
        <img src={picture} alt="Map of the streets that end up farther from an emergency room" />
        <figcaption>Red streets are farther from an emergency room than before. Darker red means more minutes added. Gray streets do not change.</figcaption>
      </figure>}
      <div className="two">
        <section data-part="towns">
          <Head className="paper-head">Who {real ? "was" : "would be"} affected</Head>
          <table>
            <thead><tr><th>Where they live</th><th>People</th><th>Minutes added</th></tr></thead>
            <tbody>
              {towns.map((t) => <tr key={t.name}><td>{t.name}</td><td>{whole(t.people)}</td><td>{minutes(t.added)}</td></tr>)}
              {rest > 0 && <tr><td>Other areas</td><td>{whole(rest)}</td><td /></tr>}
            </tbody>
          </table>
        </section>
        <div>
          <section data-part="next">
            <Head className="paper-head">Where they {real ? "had" : "would have"} to go instead</Head>
            <table>
              <thead><tr><th>Next closest emergency room</th><th>People</th></tr></thead>
              <tbody>{r.next.slice(0, 5).map((n) => <tr key={n.name}><td>{n.name}</td><td>{whole(n.people)}</td></tr>)}</tbody>
            </table>
          </section>
          {r.heart > 0 && <section data-part="health">
            <Head className="paper-head">Who may need emergency care there</Head>
            <p>About {about(r.heart)} adults have heart disease, {about(r.stroke)} have had a stroke and {about(r.asthma)} have asthma. About {about(r.noRide)} have no reliable ride{r.households > 0 ? `, and ${about(r.noCar)} of the ${whole(r.households)} households have no car` : ""}.</p>
          </section>}
        </div>
      </div>
      <section data-part="ask">
        <Head className="paper-head">Questions to ask</Head>
        <ol>
          <li>{report && traffic ? `The state's report says ${report.state_minutes} minutes to Ingalls. Usual traffic takes about ${Math.round(usual(traffic, report.clear_minutes))}. Did it assume empty roads?` : real === "west-suburban" ? "Illinois limits a temporary closure to one year. Will emergency care be back by late March 2027?" : "Do the drive times in the application assume empty roads?"}</li>
          <li>Has {r.next[0].name} agreed in writing to take more emergency patients, and how many?</li>
          <li>Which hospital will take heart attack and stroke patients, and how many minutes farther is it?</li>
          <li>How will the roughly {about(r.noCar)} households without a car get there?</li>
          <li>{metro && !stillOver(city, closed, best, RISK, { traffic }) ? `Could ${best.name} open an emergency center? Nobody would lose ${RISK} minutes or more.` : real ? "Can emergency care reopen at this site before the rest of the hospital does?" : "Will any emergency care stay at this site after the hospital closes?"}</li>
        </ol>
      </section>
      <section data-part="own">
        <Head className="paper-head">In my own words</Head>
        {preview ? <div className="own">{own || "\u00a0"}</div> : <textarea className="own" rows={2} value={own} onChange={(e) => writeOwn(e.target.value)} aria-label="In my own words" placeholder="Type one or two sentences about why this matters to you." />}
      </section>
      <p className="fine">
        People are 2020 Census counts, placed at the center of each census tract. {traffic ? `Drive times use Census street data, adjusted with rideshare trips on Chicago's Far South Side and tested on ${whole(traffic.trips)} others (average error ${traffic.error.toFixed(1)} minutes).` : "Drive times use Census street data and assume empty roads, so real drives take longer."} Ambulance speed, trains and hospital crowding are not included. Illness and rides: CDC PLACES 2025 estimates. Car ownership: American Community Survey 2020 to 2024. {real === "west-suburban" ? "Map: Census street data." : `Map: Overture Maps, © OpenStreetMap contributors, aerial photo from ${city.key === "chicago" ? "Cook County, " : ""}USDA and USGS.`} Made with Aetra.
      </p>
    </article>
  );
}
