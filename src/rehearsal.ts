import type { Call } from './call';

// A stand-in for the conversation. It gives the lamp something to follow until
// the recorded call arrives. Times match the script in the 2D version, in
// milliseconds after the bell.
const answered = 1600,
  over = 28600;
const turns = [
  [1600, 5000],
  [8900, 12500],
  [14600, 18800],
  [21600, 26000],
] as const;

// Loudness of an imagined sentence: syllables of uneven length and weight,
// short gaps between words, and a breath in the middle.
export function murmur(length: number, seed: number) {
  let n = seed >>> 0;
  const random = () => {
    n = (n + 0x6d2b79f5) >>> 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const beats: { at: number; span: number; peak: number }[] = [];
  const breath = length * (0.42 + 0.16 * random());
  let breathed = false;
  for (let at = 60; at < length - 160; ) {
    if (!breathed && at > breath) {
      at += 260 + 160 * random();
      breathed = true;
    }
    const span = 120 + 130 * random();
    const settle = 1 - 0.3 * (at / length);
    beats.push({ at, span, peak: (0.52 + 0.48 * random()) * settle });
    at += span * 0.86 + (random() < 0.34 ? 40 + 70 * random() : 0);
  }
  return (time: number) => {
    let level = 0;
    for (const { at, span, peak } of beats) {
      const x = (time - at) / span;
      if (x > 0 && x < 1) level = Math.max(level, peak * Math.sin(Math.PI * x ** 0.7));
    }
    return level;
  };
}

export function rehearse(call: Call, setVoiceLevel: (level: number) => void) {
  call.cue(answered, () => call.setPhase('live'));
  turns.forEach(([from, to], i) => {
    const voice = murmur(to - from, 71 + i * 977);
    call.cue(from, () => {
      const start = performance.now();
      const speak = () => {
        const time = performance.now() - start;
        setVoiceLevel(time < to - from ? voice(time) : 0);
        if (time < to - from) call.cue(16, speak);
      };
      speak();
    });
  });
  call.cue(over, () => call.hangUp());
}
