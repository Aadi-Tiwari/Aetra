import { useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Paper, type PaperDetails } from "../shared/Paper.tsx";
import { Steps } from "../shared/Steps.tsx";
import { Talk } from "../shared/Talk.tsx";

const NOTE = {
  metrosouth: "MetroSouth's hearing was on July 24, 2019. Use these steps for the next closure.",
  "west-suburban": "We found no application to close West Suburban for good as of December 31, 2026. If one comes, step 1 starts with its notice.",
};

/** The hearing page in a window over the map, ready to fill in and print, with what to do with it beside it. It sits directly in the body, because printing hides everything else there. */
export function Sheet({ details, onClose, onPick }: { details: PaperDetails; onClose: (closed: PaperDetails) => void; /** Back to the map to add a street, when there is a map and no street yet. */ onPick?: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  /* Another page can be asked for in the same moment this one closes, so it opens again for every new page. */
  useLayoutEffect(() => { const d = dialog.current; if (!d) return; if (!d.open) d.showModal(); d.scrollTop = 0; }, [details]);
  useEffect(() => { const d = dialog.current; return () => d?.close(); }, []);
  return createPortal(
    <dialog id="sheet" ref={dialog} aria-label="Hearing page" onClose={() => { /* The signal for the last page can arrive after the next one has opened. */ if (!dialog.current?.open) onClose(details); }}>
      <div className="sheet-bar">
        <button className="button" type="button" id="print" onClick={() => print()}>Print or save as PDF</button>
        <button className="plain" type="button" id="close-sheet" onClick={() => dialog.current?.close()}>Close</button>
      </div>
      <div className="sheet-body">
        <Paper {...details} id="paper" />
        <aside aria-label="What to do next">
          <h2>What to do next</h2>
          {details.real && <p>{NOTE[details.real]}</p>}
          {onPick && <p>Your own street is not on this page yet. <button className="plain" type="button" id="pick" onClick={onPick}>Pick it on the map</button></p>}
          <Steps illinois={details.city.key === "chicago" || details.city.key === "west-suburban"} />
          <Talk closure={details} />
        </aside>
      </div>
    </dialog>,
    document.body,
  );
}
