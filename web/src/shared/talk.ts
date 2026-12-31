/* What to say at a hearing, made from the same numbers as the printed page. No drawing code, so it can be tested alone. */

import { type City, namesOf, type Outcome, RISK, stillOver } from "./model.ts";
import { about, whole } from "./numbers.ts";

/** Closures that really happened. They are told in the past tense and ask their own questions. */
export type Real = "metrosouth" | "west-suburban";
export interface Closure { city: City; closed: number[]; result: Outcome; real?: Real }

/** A calm speaking pace, in words a minute. */
const PACE = 130;

export function talk({ city, closed, result: r, real }: Closure, own = ""): string[] {
  const name = namesOf(city, closed), many = closed.length > 1, far = r.over(RISK), [first] = r.next, best = city.sites[0];
  const how = `from ${Math.round(r.before)} to ${Math.round(r.after)} minutes ${city.traffic ? "in usual traffic" : "on empty roads"}`;
  return [
    `My name is [your name] and I live in [your town].${own.trim() ? ` ${own.trim()}` : ""}`,
    real
      ? `When ${name} closed, ${whole(r.people)} people lost their closest emergency room. Their average drive went ${how}.`
      : `If ${name} close${many ? "" : "s"}, ${whole(r.people)} people lose their closest emergency room. Their average drive would go ${how}.`,
    ...(far ? [`For ${whole(far)} of them, the drive ${real ? "grew" : "would grow"} by ${RISK} minutes or more. A national study of heart attack patients found 1.6 more deaths per 100 within 90 days where a closure added 10 to 30 minutes.`] : []),
    ...(r.heart ? [`About ${about(r.heart)} adults in that area have heart disease, and about ${about(r.stroke)} have had a stroke. About ${about(r.noRide)} have no reliable ride.`] : []),
    `For ${whole(first.people)} people, the closest emergency room ${real ? "is now" : "would be"} ${first.name}. Has it agreed in writing to take more emergency patients, and how many?`,
    real === "west-suburban" ? "This closure was called temporary in March 2026. Please do not allow more time without a written date for emergency care to come back."
      : real === "metrosouth" && !stillOver(city, closed, best, RISK, { traffic: city.traffic }) ? `Please help bring emergency care back. With an emergency center at ${best.name}, nobody would lose ${RISK} minutes or more.`
        : "Please get written answers to the questions on my page before you decide.",
    "The page I am handing in shows where the numbers come from. Thank you.",
  ];
}

/** How long it takes to say, in seconds, to the nearest ten. */
export const seconds = (words: string[]) => Math.round(((words.join(" ").split(/\s+/).length / PACE) * 60) / 10) * 10;
