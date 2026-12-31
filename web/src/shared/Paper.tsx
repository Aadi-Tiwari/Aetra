import { type City, type Outcome, usual } from "./model.ts";
import { whole } from "./numbers.ts";

const about = (n: number) => (n >= 1000 ? Math.round(n / 100) * 100 : Math.round(n / 10) * 10).toLocaleString("en-US");
const minutes = (n: number) => (n < 0.95 ? "under 1" : `${Math.round(n)}`);

function names(city: City, closed: number[]) {
  const list = closed.map((i) => city.hospitals[i].name);
  return list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list.at(-1)}` : list[0];
}

/** Where the visitor's own sentence is kept, in this browser tab only, between the front page and the printed page. */
export const OWN_WORDS = "aetra-own-words";

export interface PaperDetails { city: City; closed: number[]; result: Outcome; /** Missing when this browser can't draw the map. */ picture: string | null; /** The real 2019 closure, told in the past tense. */ metro?: boolean }

/** The one printed page a person brings to a hearing. */
export function Paper({ city, closed, result: r, picture, metro = false, preview = false, id, own = "" }: PaperDetails & { preview?: boolean; id?: string; own?: string }) {
  const name = names(city, closed), many = closed.length > 1, { traffic } = city;
  const kind = traffic ? "in usual traffic" : "on empty roads", many5 = r.over(5);
  const towns = r.towns.slice(0, 8), rest = r.towns.slice(8).reduce((s, t) => s + t.people, 0);
  const report = metro ? city.routes.find((q) => q.name === "Ingalls Memorial Hospital") : null;
  const Title = preview ? "p" : "h1", Head = preview ? "p" : "h2";
  return (
    <article className="paper" id={id}>
      <header>
        <Title className="paper-title">
          {metro ? `When ${name} closed, ${whole(r.people)} people lost their closest emergency room` : `If ${name} close${many ? "" : "s"}, ${whole(r.people)} people lose their closest emergency room`}
        </Title>
      </header>
      <p className="lead">
        Their average drive {metro ? "went" : "would go"} from {Math.round(r.before)} to {Math.round(r.after)} minutes {kind}. {many5 > 0 ? `For ${whole(many5)} of them it ${metro ? "grew" : "would grow"} by 5 minutes or more, each way.` : `The longest increase would be about ${minutes(r.most)} minutes, each way.`}
      </p>
      {picture && <figure data-part="map">
        <img src={picture} alt="Map of the streets that end up farther from an emergency room" />
        <figcaption>Red streets are farther from an emergency room than before. Darker red means more minutes added. Gray streets do not change.</figcaption>
      </figure>}
      <div className="two">
        <section data-part="towns">
          <Head className="paper-head">Who {metro ? "was" : "would be"} affected</Head>
          <table>
            <thead><tr><th>Where they live</th><th>People</th><th>Minutes added</th></tr></thead>
            <tbody>
              {towns.map((t) => <tr key={t.name}><td>{t.name}</td><td>{whole(t.people)}</td><td>{minutes(t.added)}</td></tr>)}
              {rest > 0 && <tr><td>Other areas</td><td>{whole(rest)}</td><td /></tr>}
            </tbody>
          </table>
        </section>
        <section data-part="next">
          <Head className="paper-head">Where they {metro ? "had" : "would have"} to go instead</Head>
          <table>
            <thead><tr><th>Next closest emergency room</th><th>People</th></tr></thead>
            <tbody>{r.next.slice(0, 5).map((n) => <tr key={n.name}><td>{n.name}</td><td>{whole(n.people)}</td></tr>)}</tbody>
          </table>
          {r.households > 0 && <p className="gap">About {about(r.noCar)} of these {whole(r.households)} households have no car.</p>}
        </section>
      </div>
      <section data-part="ask">
        <Head className="paper-head">Questions to ask</Head>
        <ol>
          <li>{report && traffic ? `The state's report lists Ingalls as ${report.state_minutes} minutes away. In usual traffic it is about ${Math.round(usual(traffic, report.clear_minutes))}. Were the report's times for empty roads?` : "Do the drive times in the application assume empty roads?"}</li>
          <li>Has {r.next[0].name} agreed in writing to take more emergency patients, and how many?</li>
          <li>How will the roughly {about(r.noCar)} households without a car get there?</li>
          <li>Will any emergency care stay at this site after the hospital closes?</li>
        </ol>
      </section>
      <section data-part="own">
        <Head className="paper-head">In my own words</Head>
        {preview ? <div className="own">{own || "\u00a0"}</div> : <textarea className="own" rows={2} defaultValue={sessionStorage.getItem(OWN_WORDS) ?? ""} onChange={(e) => sessionStorage.setItem(OWN_WORDS, e.target.value)} aria-label="In my own words" placeholder="Type one or two sentences about why this matters to you." />}
      </section>
      <p className="fine">
        People are 2020 Census counts, placed at the center of each census tract. {traffic ? `Drive times use Census street data, adjusted with rideshare trips on Chicago's Far South Side and tested on ${whole(traffic.trips)} others (average error ${traffic.error.toFixed(1)} minutes).` : "Drive times use Census street data and assume empty roads, so real drives take longer."} Ambulance speed, trains and hospital crowding are not included. Car ownership: American Community Survey 2020 to 2024. Map: Overture Maps, © OpenStreetMap contributors, aerial photo from USDA and USGS. Made with Aetra.
      </p>
    </article>
  );
}
