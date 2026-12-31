import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Paper, type PaperDetails } from "../shared/Paper.tsx";

/** The hearing page in a window over the map, ready to fill in and print. It sits directly in the body, because printing hides everything else there. */
export function Sheet({ details, onClose }: { details: PaperDetails; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = dialog.current; d?.showModal(); if (d) d.scrollTop = 0; return () => d?.close(); }, []);
  return createPortal(
    <dialog id="sheet" ref={dialog} aria-label="Hearing page" onClose={onClose}>
      <div className="sheet-bar">
        <button className="button" type="button" id="print" onClick={() => print()}>Print or save as PDF</button>
        <button className="plain" type="button" id="close-sheet" onClick={() => dialog.current?.close()}>Close</button>
      </div>
      <Paper {...details} id="paper" />
    </dialog>,
    document.body,
  );
}
