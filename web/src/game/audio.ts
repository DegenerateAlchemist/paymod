let ctx: AudioContext | null = null;
let muted = false;

export function setMuted(m: boolean) {
  muted = m;
}

export function isMuted(): boolean {
  return muted;
}

function getCtx(): AudioContext | null {
  if (muted || typeof window === "undefined") return null;
  if (!ctx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (AudioCtx) ctx = new AudioCtx();
  }
  return ctx;
}

function beep(
  freq: number,
  duration: number,
  type: OscillatorType = "square",
  gainVal = 0.08,
  delay = 0
) {
  const c = getCtx();
  if (!c) return;
  const now = c.currentTime + delay;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(gainVal, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(now);
  osc.stop(now + duration);
}

export const sfx = {
  crate() {
    beep(587, 0.08, "square", 0.07, 0);
    beep(880, 0.12, "square", 0.07, 0.07);
  },
  shakedown() {
    beep(220, 0.12, "sawtooth", 0.1, 0);
    beep(165, 0.18, "sawtooth", 0.1, 0.11);
  },
  payStamp() {
    beep(130, 0.12, "triangle", 0.14, 0);
    beep(523, 0.1, "square", 0.07, 0.1);
  },
  meltBurst() {
    beep(300, 0.08, "sawtooth", 0.09, 0);
    beep(450, 0.08, "square", 0.08, 0.07);
    beep(660, 0.1, "square", 0.08, 0.14);
    beep(990, 0.16, "square", 0.08, 0.22);
  },
  robbed() {
    beep(260, 0.12, "sawtooth", 0.1, 0);
    beep(190, 0.14, "sawtooth", 0.1, 0.11);
    beep(110, 0.24, "sawtooth", 0.1, 0.22);
  },
  safeHouse() {
    beep(523, 0.09, "square", 0.08, 0);
    beep(659, 0.09, "square", 0.08, 0.09);
    beep(784, 0.09, "square", 0.08, 0.18);
    beep(1046, 0.22, "square", 0.09, 0.27);
  },
  dash() {
    beep(320, 0.06, "triangle", 0.09, 0);
    beep(640, 0.09, "triangle", 0.07, 0.04);
  },
};
