let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof AudioContext === "undefined") return null;
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function beep(freq: number, dur: number, type: OscillatorType, gain = 0.04): void {
  const ac = audio();
  if (!ac) return;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.value = gain;
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  osc.connect(g);
  g.connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + dur);
}

export function unlockAudio(): void {
  audio();
}

export const sfx = {
  shoot: () => beep(180, 0.08, "square", 0.03),
  bounce: () => beep(420, 0.05, "triangle", 0.025),
  hit: () => beep(90, 0.12, "sawtooth", 0.04),
  pickup: () => beep(620, 0.12, "sine", 0.04),
  explode: () => beep(70, 0.22, "sawtooth", 0.05),
};
