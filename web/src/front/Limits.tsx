import { useState } from "react";
import { Words } from "../ui/Words.tsx";

const LIMITS = [
  ["How many people will die", <><a href="https://www.nber.org/papers/w22861">The best study we found</a> ties higher heart attack deaths to drives that grow by 30 minutes or more. Blue Island's grew by about 10.</>],
  ["How fast an ambulance goes", "These are car trips. Sirens and freight trains are not in the model."],
  ["Whether the next hospital has room", "A closer emergency room can still have a long wait."],
  ["Usual traffic outside Chicago", "The other four cities show empty-road times, so real drives take longer."],
] as const;

export function Limits() {
  const [open, setOpen] = useState(0);
  return (
    <section className="solid limits" data-scene="limits" id="limits" aria-labelledby="limits-title">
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
