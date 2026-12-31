import { asset, page } from "../shared/motion.ts";
import { whole } from "../shared/numbers.ts";
import { WEST, west, westResult, westSpots } from "../shared/west.ts";
import { LinkButton } from "../ui/Button.tsx";
import { Words } from "../ui/Words.tsx";

const [first] = westResult.next, NAMED = westResult.next.map((n) => n.name);

/** The same count for a hospital that stopped taking emergency patients in 2026. */
export function Again() {
  return (
    <section className="solid again" data-scene="again" id="again" aria-labelledby="again-title">
      <div className="text">
        <Words id="again-title">It happened again in March 2026</Words>
        <p>West Suburban Medical Center in Oak Park, Illinois <a href="https://www.oakpark.com/2026/03/25/west-suburban-medical-center-closes-patient-care-amid-payroll-crisis/">stopped taking emergency patients on March 25, 2026</a>. It was the closest emergency room for {whole(westResult.people)} people.</p>
        <p>Their drive only grows from about {Math.round(westResult.before)} to {Math.round(westResult.after)} minutes on empty roads. The bigger change is at {first.name}, now the closest emergency room for {whole(first.people)} of them. In June, a state representative said it was <a href="https://www.cbsnews.com/chicago/news/west-suburban-medical-center-reopening-questions/">feeling the pressure of the extra patients</a>.</p>
        <p>This one is not settled. The closure is called temporary, and Illinois <a href="https://ilga.gov/ftp/JCAR/AdminCode/077/077011300B02400R.html">limits that to one year</a> unless its board allows more. By late March 2027 the owner has to <a href="https://abc7chicago.com/post/oak-park-west-suburban-medical-center-leaders-outline-plans-future-hospital-abruptly-closed-last-week/18820997/">reopen, ask for more time or close it for good</a>. In December its manager said it <a href="https://www.oakpark.com/2026/12/26/insight-health-says-west-sub-cannot-be-reopened-in-its-current-state/">could not reopen in its current state</a>.</p>
        <p className="actions"><LinkButton href={page("try.html#west")}>Open its hearing page</LinkButton></p>
      </div>
      <figure>
        <div className="flat-map">
          <img src={asset("west-suburban.webp")} width={1100} height={1100} loading="lazy" alt="Map of the streets around Oak Park that are now farther from an emergency room" />
          {westSpots.map(({ hospital, left, top }) => {
            const { name } = west.hospitals[hospital], shut = hospital === WEST;
            return (shut || NAMED.includes(name)) && <span key={name} className={shut ? "spot shut" : "spot"} style={{ left: `${left}%`, top: `${top}%` }}>{name.replace(/ (Memorial )?(Hospital|Medical Center)$/, "")}</span>;
          })}
        </div>
        <figcaption>Red streets are farther from an emergency room than before. Darker red means more minutes.</figcaption>
      </figure>
    </section>
  );
}
