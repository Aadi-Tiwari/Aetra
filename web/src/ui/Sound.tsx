import { useState } from "react";
import { sound } from "../shared/sound.ts";

export function Sound() {
  const [on, setOn] = useState(false);
  return <button type="button" className={on ? "sound on" : "sound"} aria-pressed={on} onClick={() => setOn(sound.toggle())}><i /><i /><i /><i /><span>{on ? "Sound on" : "Sound off"}</span></button>;
}
