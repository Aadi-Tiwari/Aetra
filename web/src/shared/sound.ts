/* Sound made in the browser, with no audio files. It stays off until someone turns it on. */

let audio: AudioContext | null = null;
let out: GainNode, hum: GainNode, wind: BiquadFilterNode, rumble: GainNode, rumbleTone: OscillatorNode;

function build() {
  audio = new AudioContext();
  out = audio.createGain();
  out.gain.value = 0;
  out.connect(audio.destination);
  /* A quiet chord for the city, two notes slightly apart so it moves. */
  hum = audio.createGain();
  hum.gain.value = 0.05;
  const soft = audio.createBiquadFilter();
  soft.type = "lowpass"; soft.frequency.value = 420;
  hum.connect(soft).connect(out);
  for (const f of [98, 98.6, 146.8, 220.4]) { const o = audio.createOscillator(); o.type = "triangle"; o.frequency.value = f; o.connect(hum); o.start(); }
  /* Air: filtered noise. */
  const noise = audio.createBuffer(1, audio.sampleRate * 3, audio.sampleRate), data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const air = audio.createBufferSource(), airLevel = audio.createGain();
  air.buffer = noise; air.loop = true;
  wind = audio.createBiquadFilter();
  wind.type = "bandpass"; wind.frequency.value = 500; wind.Q.value = 0.6;
  airLevel.gain.value = 0.035;
  air.connect(wind).connect(airLevel).connect(out);
  air.start();
  rumble = audio.createGain();
  rumble.gain.value = 0;
  rumbleTone = audio.createOscillator();
  rumbleTone.type = "sawtooth"; rumbleTone.frequency.value = 40;
  const dull = audio.createBiquadFilter();
  dull.type = "lowpass"; dull.frequency.value = 130;
  rumbleTone.connect(dull).connect(rumble).connect(out);
  rumbleTone.start();
}

function note(from: number, to: number, seconds: number, level: number, type: OscillatorType = "sine") {
  if (!audio || !sound.on) return;
  const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + seconds);
  g.gain.setValueAtTime(level, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + seconds);
}

export const sound = {
  on: false,
  toggle() {
    if (!audio) build();
    this.on = !this.on;
    void audio?.resume();
    out.gain.setTargetAtTime(this.on ? 0.8 : 0, audio?.currentTime ?? 0, 0.25);
    return this.on;
  },
  /** Night is lower and duller than day. */
  mood(dark: number) {
    if (!audio || !this.on) return;
    wind.frequency.setTargetAtTime(620 - 380 * dark, audio.currentTime, 0.6);
    hum.gain.setTargetAtTime(0.05 - 0.02 * dark, audio.currentTime, 0.6);
  },
  /** Grows while the button is held. */
  hold(share: number) {
    if (!audio) return;
    rumble.gain.setTargetAtTime(share * 0.5, audio.currentTime, 0.05);
    rumbleTone.frequency.setTargetAtTime(38 + share * 30, audio.currentTime, 0.05);
  },
  thump() { note(120, 28, 1.6, 0.9); note(700, 60, 0.5, 0.12, "triangle"); },
  tick() { note(1500, 900, 0.05, 0.05); },
  arrive() { note(520, 780, 0.35, 0.08); },
  rise() { note(196, 392, 1.2, 0.16, "triangle"); note(294, 587, 1.5, 0.1, "triangle"); },
};
