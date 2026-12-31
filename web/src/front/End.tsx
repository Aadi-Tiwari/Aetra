import { page } from "../shared/motion.ts";
import { LinkButton } from "../ui/Button.tsx";
import { Words } from "../ui/Words.tsx";

export function End() {
  return (
    <section className="scene end" data-scene="end" id="start" aria-labelledby="end-title">
      <div className="stick">
        <div className="words" data-words>
          <Words id="end-title">Is a hospital near you closing?</Words>
          <p>Illinois posts applications to close on its <a href="https://hfsrb.illinois.gov/">review board's site</a>. If your hospital is on one of these maps, close it here first and see what changes.</p>
          <p className="actions"><LinkButton className="large" href={page("try.html")}>Check another hospital</LinkButton></p>
        </div>
        {/* The map data and the county photo may only be used with their owners named here. The full list is in the README. */}
        <footer className="site-footer">
          <p className="call"><strong>In an emergency, call 911.</strong> Aetra shows drive times for public meetings. It does not give medical advice.</p>
          <p>Map data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> and <a href="https://docs.overturemaps.org/attribution/">Overture Maps Foundation</a>. Aerial photo © Cook County, Illinois. <a href="https://github.com/Aadi-Tiwari/Aetra#data-and-credits">All sources</a></p>
        </footer>
      </div>
    </section>
  );
}
