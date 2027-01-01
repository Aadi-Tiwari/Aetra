import { useState } from "react";
import { Words } from "../ui/Words.tsx";

const LIMITS = [
  ["How many people will die", <>Aetra does not predict deaths. <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC5297408/">A national study</a> found more heart attack deaths where drives grew by 10 minutes or more. <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC4096136/">A California study</a>, where most trips grew by less than a mile, found no clear change. Neither one looked at Blue Island by itself.</>],
  ["How fast an ambulance goes", "These are car trips. Sirens and freight trains are not in the model."],
  ["Whether the next hospital has room", "A closer emergency room can still have a long wait."],
  ["How long the bus took in 2019", "Bus and train times come from the January 2027 weekday timetable, because the 2019 one is no longer posted."],
  ["Usual traffic outside Chicago", "The other four cities show empty-road times, so real drives take longer."],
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
