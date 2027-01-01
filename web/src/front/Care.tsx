import { about, whole } from "../shared/numbers.ts";
import { Words } from "../ui/Words.tsx";
import { Loop } from "./Film.tsx";
import { useBlueIsland } from "./useBlueIsland.ts";

const FILE = "https://hfsrb.illinois.gov/project.metrosouth-medical-center--blue-island--e-024-19.html";
const NOTICE = "https://hfsrb.illinois.gov/content/dam/soi/en/web/hfsrb/projects/temporary-suspension/2026/roseland-community-hospital/2026-10-02%20Roseland%20Community%20Hospital%20Suspension%20Notification.pdf";

/** What a longer trip means for four kinds of patients, over an ambulance held up by a train. */
export function Care() {
  const blue = useBlueIsland(true);
  if (!blue) return <section className="care" data-scene="care" id="care"><Loop name="crossing" /></section>;
  const { heart, stroke, noRide, over, next: [first] } = blue.result;
  const patients = [
    { count: about(heart), what: "adults have heart disease", text: <><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC5297408/">A study of 1.35 million patients</a> found 1.6 more deaths per 100 heart attack patients within 90 days where a closure made the drive 10 to 30 minutes longer. Here, {whole(over(10))} people lost more than 10 minutes.</> },
    { count: about(stroke), what: "adults have had a stroke", text: <>MetroSouth was a certified stroke center with 297 stroke patients in 2018. A speech pathologist <a href={FILE}>told the state</a> that a surprising number drove themselves or asked family to drive.</> },
    { count: "1,399", what: "babies were born at MetroSouth in 2017", text: <>{first.name} is now the closest emergency room for {whole(first.people)} of the people who lost MetroSouth. It <a href="https://news.wttw.com/node/55353">closed its own maternity ward</a> on October 31, 2026, <a href={NOTICE}>with no date to reopen</a>.</> },
    { count: about(noRide), what: "adults have no reliable ride", text: <>Without a car, the average trip to an emergency room goes from 28 to 40 minutes, by bus, by train or on foot. That uses the January 2027 timetable and includes the waiting.</> },
  ];
  return (
    <section className="care" data-scene="care" id="care" aria-labelledby="care-title">
      <Loop name="crossing" />
      <div className="over">
        <Words id="care-title">Why minutes matter</Words>
        <div>
          <ul className="patients">
            {patients.map(({ count, what, text }) => <li key={what}><h3><b>{count}</b> {what}</h3><p>{text}</p></li>)}
          </ul>
          <p className="small">Illness and ride counts are CDC estimates for the areas that lost their closest emergency room.</p>
        </div>
      </div>
    </section>
  );
}
