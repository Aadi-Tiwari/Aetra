import { useState } from "react";
import { useOwn } from "./own.ts";
import { type Closure, seconds, talk } from "./talk.ts";

const clock = (s: number) => [s >= 60 && `${Math.floor(s / 60)} minute${s >= 120 ? "s" : ""}`, s % 60 && `${s % 60} seconds`].filter(Boolean).join(" ");

/** The words to say out loud, with the visitor's own sentence in them and a button to copy them. */
export function Talk({ closure, as: Head = "h3" }: { closure: Closure; as?: "h2" | "h3" }) {
  const words = talk(closure, useOwn()), [note, setNote] = useState("");
  const copy = () => navigator.clipboard.writeText(words.join("\n\n")).then(() => setNote("Copied."), () => setNote("This browser blocked copying. Select the words and copy them."));
  return (
    <section className="talk" aria-label="What to say">
      <Head>What to say</Head>
      <blockquote>{words.map((p) => <p key={p}>{p}</p>)}</blockquote>
      <p className="small">This takes about {clock(seconds(words))}. Use the rest of your three minutes for your own story.</p>
      <p className="actions"><button className="plain" type="button" onClick={() => void copy()}>Copy the words</button><span role="status">{note}</span></p>
    </section>
  );
}
