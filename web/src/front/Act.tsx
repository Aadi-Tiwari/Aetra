import { page } from "../shared/motion.ts";
import { Steps } from "../shared/Steps.tsx";
import { Talk } from "../shared/Talk.tsx";
import type { Closure } from "../shared/talk.ts";
import { WEST, west, westResult } from "../shared/west.ts";
import { Words } from "../ui/Words.tsx";

const CLOSURE: Closure = { city: west, closed: [WEST], result: westResult, real: "west-suburban" };

/** What a person does next: ask, send, speak. The words are ready for the closure that is still open. */
export function Act() {
  return (
    <section className="solid act" data-scene="act" id="act" aria-labelledby="act-title">
      <div className="text">
        <Words id="act-title">What you can do about it</Words>
        <Steps illinois />
        <p className="small">These are Illinois' rules, checked on December 31, 2026. Each notice has the exact dates.</p>
      </div>
      <div className="text">
        <Talk closure={CLOSURE} />
        <p className="small">These words are for West Suburban. We found no application to close it for good as of December 31, 2026. <a href={page("try.html")}>Make the page for another hospital</a> to get words for that one.</p>
      </div>
    </section>
  );
}
