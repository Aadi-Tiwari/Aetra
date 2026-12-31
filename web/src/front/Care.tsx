import { about, whole } from "../shared/numbers.ts";
import { Words } from "../ui/Words.tsx";
import { useFact, useShow } from "./context.ts";
import { CARE_STEPS } from "./shots.ts";
import { useLenis } from "./useLenis.ts";

const FILE = "https://hfsrb.illinois.gov/project.metrosouth-medical-center--blue-island--e-024-19.html";

/** What a longer trip means for four kinds of patients, told at the dark emergency entrance. */
export function Care() {
  const show = useShow(), lenis = useLenis(), ready = useFact((f) => f.ready), step = useFact((f) => f.step);
  if (!ready) return <section className="scene care" data-scene="care" id="care"><div className="stick" /></section>;
  const { heart, stroke, noRide, over, next: [first] } = show.result;
  const patients = [
    { name: "Heart attack", count: about(heart), what: "adults have heart disease", text: <><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC5297408/">A study of 1.35 million patients</a> found 1.6 more deaths per 100 within 90 days where a closure made the drive 10 to 30 minutes longer. In Blue Island, {whole(over(10))} people lost more than 10 minutes.</> },
    { name: "Stroke", count: about(stroke), what: "adults have had one", text: <>MetroSouth was a certified stroke center with 297 stroke patients in 2018. A speech pathologist <a href={FILE}>told the state</a> that a surprising number drove themselves or asked family to drive.</> },
    { name: "Giving birth", count: "1,399", what: "babies born at MetroSouth in 2017", text: <>The count is from the <a href={FILE}>state's file on the closure</a>. {first.name} is now the closest emergency room for {whole(first.people)} people, and it <a href="https://news.wttw.com/node/55353">closed its own maternity ward</a> on October 31, 2026.</> },
    { name: "No car", count: about(noRide), what: "adults have no reliable ride", text: <>By bus or train, the average trip to an emergency room goes from 28 to 40 minutes, waiting included. That uses the January 2027 timetable.</> },
  ].slice(0, CARE_STEPS);
  const to = (i: number) => {
    const y = show.place("care", (i + 0.5) / CARE_STEPS);
    if (lenis.current) lenis.current.scrollTo(y, { duration: 0.6 }); else scrollTo(0, y);
  };
  return (
    <section className="scene care" data-scene="care" id="care" aria-labelledby="care-title">
      <div className="stick">
        <div className="words" data-words>
          <Words id="care-title">Why minutes matter</Words>
          <ul className="patients">
            {patients.map(({ name, count, what, text }, i) => (
              <li key={name} className={step === i ? "open" : ""}>
                <button type="button" aria-expanded={step === i} aria-controls={`patient-${i}`} onClick={() => to(i)}><span>{name}</span><b>{count}</b><em>{what}</em></button>
                <div id={`patient-${i}`} inert={step !== i}><p>{text}</p></div>
              </li>
            ))}
          </ul>
          <p className="small">Illness and ride counts are CDC estimates for the areas that lost their closest emergency room.</p>
        </div>
      </div>
    </section>
  );
}
