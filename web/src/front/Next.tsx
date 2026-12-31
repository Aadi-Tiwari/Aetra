import { whole } from "../shared/numbers.ts";
import { Words } from "../ui/Words.tsx";
import { useFact, useShow } from "./context.ts";

/** The cars from the clock, piled up over the hospitals they reached. */
export function Next() {
  const show = useShow(), ready = useFact((f) => f.ready), tower = useFact((f) => f.tower);
  return (
    <section className="scene next" data-scene="next" id="next" aria-labelledby="next-title">
      <div className="stick">
        <div className="words">
          <div className="head" data-words><Words id="next-title">Three hospitals took 92% of them</Words>
          <p>Each pile is the people who now have that hospital closest. A month after it closed, the fire chief named the same three.</p></div>
          {ready && (
            <ul className="piles" data-words onPointerLeave={() => show.lookAt(null)}>
              {show.result.next.slice(0, 4).map((n) => {
                const id = show.drives.hospitals.findIndex((h) => h.name === n.name);
                return (
                  <li key={n.name} style={{ "--share": n.share } as React.CSSProperties}>
                    <button type="button" aria-pressed={tower === id} onPointerMove={(e) => { if (e.pointerType === "mouse" && tower !== id) show.lookAt(id); }} onClick={(e) => show.lookAt(tower === id && e.detail === 0 ? null : id)}>
                      <span>{n.name}</span><b>{whole(n.people)}</b><i />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
