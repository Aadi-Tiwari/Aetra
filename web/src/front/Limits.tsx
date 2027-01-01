import { useState } from "react";
import { Words } from "../ui/Words.tsx";

const LIMITS = [
  ["How many people will die", <>Aetra does not predict deaths. <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC5297408/">A national study</a> found more heart attack deaths where drives grew by 10 minutes or more. <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC4096136/">A California study</a>, where most trips grew by less than a mile, found no clear change. Neither one looked at Blue Island by itself.</>],
  ["How fast an ambulance goes", "The minutes are for a car in usual traffic, starting at the patient's home. An ambulance with its siren on can be faster, and one that is stuck behind a freight train can be slower. Aetra also leaves out the time it takes an ambulance to reach the patient."],
  ["Whether the next hospital has room", "Aetra knows how far away the next emergency room is, but it does not know how many beds or nurses are free there. The closest one can still have a long wait, especially after it takes in another hospital's patients. That is why the hearing page asks if the next hospital has agreed in writing to take more people."],
  ["How long the bus took in 2019", "Bus and train times come from the January 2027 weekday timetable, because the 2019 one is no longer posted. They compare the trip today with the trip you would have today if MetroSouth were still open. Routes may have changed since it closed, so the real trips in 2019 could have been shorter or longer."],
  ["Usual traffic outside Chicago", "Only the Chicago times are adjusted with real rideshare trips. San Francisco, Houston, Fresno and New York City show how long a drive takes with no other cars on the road, so real drives take longer. You can still use them to see which neighborhoods would lose the most time."],
  ["People in the next county", "Each map counts the people of one county, or of New York City. Where an emergency room in the next county could be the closest one, that room and the streets to it are included. The people who live across that line are not counted, so a hospital near the edge serves more people than the map says."],
] as const;

export function Limits() {
  const [open, setOpen] = useState(0);
  return (
    <section className="solid limits" data-light data-scene="limits" id="limits" aria-labelledby="limits-title">
      <Words id="limits-title">What it can't tell you</Words>
      <ul>
        {LIMITS.map(([title, text], i) => (
          <li key={title} className={open === i ? "open" : ""}>
            <h3><button type="button" aria-expanded={open === i} aria-controls={`limit-${i}`} onClick={() => setOpen(open === i ? -1 : i)}>{title}</button></h3>
            <div id={`limit-${i}`} inert={open !== i}><p>{text}</p></div>
          </li>
        ))}
      </ul>
    </section>
  );
}
