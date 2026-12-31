import { useMemo } from "react";
import { Words } from "../ui/Words.tsx";
import { useFact, useShow } from "./context.ts";

/** Put emergency care back at a health center. The light that returns is the share of lost time that comes back. */
export function Fix() {
  const show = useShow(), ready = useFact((f) => f.ready), clinic = useFact((f) => f.clinic);
  const shares = useMemo(() => (ready ? [0, 1, 2, 3, 4].map((i) => show.shareOf(i)) : []), [ready, show]);
  return (
    <section className="scene fix" data-scene="fix" id="fix" aria-labelledby="fix-title">
      <div className="stick">
        <div className="words" data-words>
          <Words id="fix-title">Turn the lights back on</Words>
          <p>These five health centers already exist. Pick one, on the map or here, and open an emergency center in it.</p>
          <div className="sites" role="group" aria-label="Health centers">
            {shares.map((share, i) => (
              <button key={show.city.sites[i].id} type="button" aria-pressed={clinic === i} onClick={() => show.pickClinic(i)} style={{ "--share": share } as React.CSSProperties}>
                <span>{show.city.sites[i].name}</span><b>{clinic === i ? `${Math.round(share * 100)}%` : ""}</b><i />
              </button>
            ))}
          </div>
          <p className="told" role="status">{clinic === null ? "" : `${Math.round(shares[clinic] * 100)}% of the lost time comes back.`}{clinic === 0 ? " It is about 800 feet from MetroSouth." : ""}</p>
          <p className="small">None of them is an emergency room today. Turning one into one takes money, staff and a state license.</p>
        </div>
      </div>
    </section>
  );
}
