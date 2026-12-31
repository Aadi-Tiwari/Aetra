import { useState } from "react";
import { usual } from "../shared/model.ts";
import { Button } from "../ui/Button.tsx";
import { Words } from "../ui/Words.tsx";
import { useFact, useShow } from "./context.ts";

const LOW = 8, HIGH = 28;
const at = (m: number) => (m - LOW) / (HIGH - LOW);
const short = (name: string) => name.replace(" Hospital", "").replace(" Medical Center", "").replace("Advocate ", "");

/** The visitor guesses one drive from the state's report, then sees all eight. */
export function Guess() {
  const show = useShow(), ready = useFact((f) => f.ready), route = useFact((f) => f.route), checked = useFact((f) => f.guessed);
  const [guess, setGuess] = useState(12);
  const traffic = ready ? show.city.traffic : null, routes = ready ? show.city.routes : [], real = traffic && routes[0] ? Math.round(usual(traffic, routes[0].clear_minutes)) : 17, off = Math.abs(guess - real);
  return (
    <section className="scene guess" data-scene="guess" id="report" aria-labelledby="report-title">
      <div className="stick">
        <div className="words" data-words>
          {!checked ? (
            <>
              <Words id="report-title" key="ask">The state's report said 12 minutes</Words>
              <p>That was the drive from MetroSouth to Ingalls, the next hospital south. How long do you think it takes in usual traffic?</p>
              <label className="dial" data-cursor="Drag to guess">
                <output>{guess} min</output>
                <input type="range" id="guess" aria-label="Your guess in minutes" min={LOW} max={HIGH} value={guess} onChange={(e) => setGuess(Number(e.target.value))} style={{ "--at": at(guess) } as React.CSSProperties} />
              </label>
              <p className="actions"><Button id="check" onClick={() => show.check()}>Check my guess</Button></p>
            </>
          ) : (
            <>
              <Words id="report-title" key="told" play>{`It takes about ${real}`}</Words>
              <p>{off === 0 ? "You got it." : `You were ${off} ${off === 1 ? "minute" : "minutes"} off.`} The report's 12 minutes matches our map with no other cars on the road. All eight drives it lists take longer in usual traffic. Pick one to see it.</p>
              <p className="key" aria-hidden="true"><span><i />Report</span><span><i className="real" />Usual traffic</span></p>
              <div className="eight" role="group" aria-label="Drives from MetroSouth, minutes in the report and in usual traffic">
                {traffic && routes.map((r, i) => {
                  const m = usual(traffic, r.clear_minutes);
                  return (
                    <button key={r.name} type="button" aria-pressed={route === i} onClick={() => show.showRoute(i)} style={{ "--from": at(r.state_minutes), "--to": at(m), "--turn": i } as React.CSSProperties}>
                      <span>{short(r.name)}</span><b>{r.state_minutes}</b><i /><b>{Math.round(m)}</b>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
