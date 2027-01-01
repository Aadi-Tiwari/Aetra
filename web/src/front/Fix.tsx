import { useMemo } from "react";
import { RISK } from "../shared/model.ts";
import { whole } from "../shared/numbers.ts";
import { Words } from "../ui/Words.tsx";
import { useFact, useShow } from "./context.ts";

/** Put emergency care back at a health center. It says how many people would still lose the minutes that cost lives. The light that returns is the share of lost time that comes back. */
export function Fix() {
  const show = useShow(), ready = useFact((f) => f.ready), flat = useFact((f) => f.flat), failed = useFact((f) => f.failed), clinic = useFact((f) => f.clinic);
  const shares = useMemo(() => (ready ? [0, 1, 2, 3, 4].map((i) => show.shareOf(i)) : []), [ready, show]);
  const lost = ready ? show.result.over(RISK) : 0, still = clinic === null ? lost : show.stillFar(clinic);
  return (
    <section className="scene fix" data-scene="fix" id="fix" aria-labelledby="fix-title">
      <div className="stick">
        <div className="words" data-words>
          <Words id="fix-title">Bring emergency care back</Words>
          <p>{failed ? "The live map did not load. Reload the page to try again." : `Pick one of these five health centers${flat ? "" : ", on the map or here,"} and open an emergency center in it.`}</p>
          <p className="told" role="status">{ready && <><b>{whole(still)}</b><span>{clinic === null ? `people lost ${RISK} minutes or more. A national study found more heart attack deaths from that point.` : `people would ${still ? "still " : ""}lose ${RISK} minutes or more${still ? "" : `, down from ${whole(lost)}`}. ${Math.round(shares[clinic] * 100)}% of the lost time comes back.`}</span></>}</p>
          <div className="sites" role="group" aria-label="Health centers">
            {shares.map((share, i) => (
              <button key={show.city.sites[i].id} type="button" aria-pressed={clinic === i} onClick={() => show.pickClinic(i)} style={{ "--share": share } as React.CSSProperties}>
                <span>{show.city.sites[i].name}</span><b>{clinic === i ? `${Math.round(share * 100)}%` : ""}</b><i />
              </button>
            ))}
          </div>
          <p className="small">None of the five is an emergency room today. An emergency center there would need money, staff, a hospital to run it and a state license. State law would have to change first. It would not replace a full hospital.</p>
        </div>
      </div>
    </section>
  );
}
