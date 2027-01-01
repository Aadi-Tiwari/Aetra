/* What to say at a hearing, made from the same numbers as the printed page. No drawing code, so it can be tested alone. */

import { type City, namesOf, type Outcome, RISK, stillOver } from "./model.ts";
import { about, step, whole } from "./numbers.ts";

/** Closures that really happened. They are told in the past tense and ask their own questions. */
export type Real = "metrosouth" | "west-suburban";
/** One street a visitor picked on the map: its minutes to the closest open emergency room before and after, and which one that is after. */
export interface Street { before: number; after: number; next: string }
export interface Closure { city: City; closed: number[]; result: Outcome; real?: Real; street?: Street | null }

/** What the closure did to the visitor's own street. They say and sign it, so it only claims what whole minutes can show. */
export function fromMyStreet({ before, after, next }: Street, real: boolean) {
  const a = Math.round(before), b = Math.round(after);
  return b > a
    ? `From my street, the drive to the closest emergency room ${real ? "went" : "would go"} from ${a} to ${b} minutes. The closest one ${real ? "is now" : "would be"} ${next}.`
    : `From my street, the closest emergency room ${real ? "is" : "would"} still ${real ? "" : "be "}about ${a} minute${a === 1 ? "" : "s"} away.`;
}

/** The average drive before and after, in whole minutes. With one decimal where whole minutes would show a change that no place on the page has. */
export function average({ before, after, towns }: Pick<Outcome, "before" | "after" | "towns">) {
  const change = Math.round(after) - Math.round(before), places = towns.map((t) => step(t.added));
  const digits = change < Math.min(...places) || change > Math.max(...places) ? 1 : 0;
  return [before.toFixed(digits), after.toFixed(digits)];
}

/** How the closure moves the average drive. Sometimes that is less than a minute. */
export function drive(result: Pick<Outcome, "before" | "after" | "towns">, real: boolean) {
  const [a, b] = average(result);
  return a === b ? `${real ? "stayed" : "would stay"} at about ${b} minute${b === "1" ? "" : "s"}` : `${real ? "went" : "would go"} from ${a} to ${b} minutes`;
}

/** A calm speaking pace, in words a minute. */
const PACE = 130;

export function talk({ city, closed, result: r, real, street }: Closure, own = ""): string[] {
  const name = namesOf(city, closed), many = closed.length > 1, far = r.over(RISK), [first] = r.next, best = city.sites[0];
  const how = `${drive(r, !!real)} ${city.traffic ? "in usual traffic" : "on empty roads"}`;
  return [
    ["My name is [your name] and I live in [your town].", street && fromMyStreet(street, !!real), own.trim()].filter(Boolean).join(" "),
    real
      ? `When ${name} closed, ${whole(r.people)} people lost their closest emergency room. Their average drive ${how}.`
      : `If ${name} close${many ? "" : "s"}, ${whole(r.people)} people lose their closest emergency room. Their average drive ${how}.`,
    ...(far ? [`For ${whole(far)} of them, the drive ${real ? "grew" : "would grow"} by ${RISK} minutes or more. A national study of heart attack patients found 1.6 more deaths per 100 within 90 days where a closure added 10 to 30 minutes.`] : []),
    ...(r.heart ? [`About ${about(r.heart)} adults in that area have heart disease, and about ${about(r.stroke)} have had a stroke.${r.noRide ? ` About ${about(r.noRide)} have no reliable ride.` : ""}`] : []),
    `For ${first.people === r.people ? "all" : whole(first.people)} of the people who ${real ? "lost" : "lose"} their closest emergency room, the next one ${real ? "is" : "would be"} ${first.name}. Has it agreed in writing to take more emergency patients, and how many?`,
    real === "west-suburban" ? "This closure was called temporary in March 2026. Please do not allow more time without a written date for emergency care to come back."
      : real === "metrosouth" && !stillOver(city, closed, best, RISK, { traffic: city.traffic }) ? `Please help bring emergency care back. With an emergency center at ${best.name}, nobody would lose ${RISK} minutes or more.`
        : "Please get written answers to the questions on my page before you decide.",
    "The page I am handing in shows where the numbers come from. Thank you.",
  ];
}

/** How long it takes to say, in seconds, to the nearest ten. */
export const seconds = (words: string[]) => Math.round(((words.join(" ").split(/\s+/).length / PACE) * 60) / 10) * 10;
