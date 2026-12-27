// A desk bell, built from the way a small brass cup rings. Each mode is a pair
// of close tones, because no cup is perfectly round, and the pairs beat slowly
// against each other. High modes die first.
const modes = [
  // hertz, split, level, seconds to fade by 60 dB
  [2093, 1.7, 0.5, 3.1],
  [4712, 3.1, 0.29, 1.7],
  [5230, 2.2, 0.1, 1.3],
  [7985, 4.6, 0.12, 0.8],
  [11640, 6.1, 0.035, 0.42],
] as const;

type Audio = BaseAudioContext;

function noise(audio: Audio, seconds: number, shape: (t: number) => number, channels = 1) {
  const length = Math.ceil(audio.sampleRate * seconds);
  const buffer = audio.createBuffer(channels, length, audio.sampleRate);
  for (let c = 0; c < channels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * shape(i / audio.sampleRate);
  }
  return buffer;
}

export function strike(audio: Audio, output: AudioNode, at = audio.currentTime) {
  const bell = audio.createGain();
  bell.gain.value = 0.3;
  for (const [hertz, split, level, fade] of modes)
    for (const side of [-0.5, 0.5]) {
      const tone = audio.createOscillator(),
        gain = audio.createGain();
      tone.frequency.value = hertz + side * split;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(level * (0.5 - side * 0.24), at + 0.0016);
      gain.gain.setTargetAtTime(0, at + 0.0016, fade / 6.9);
      tone.connect(gain).connect(bell);
      tone.start(at);
      tone.stop(at + fade * 1.2);
    }
  // The clapper itself: a short, dull tick under the tone.
  const tick = audio.createBufferSource(),
    felt = audio.createBiquadFilter(),
    tap = audio.createGain();
  tick.buffer = noise(audio, 0.02, (t) => Math.exp(-t * 420));
  felt.type = 'bandpass';
  felt.frequency.value = 3100;
  felt.Q.value = 0.8;
  tap.gain.value = 0.34;
  tick.connect(felt).connect(tap).connect(bell);
  tick.start(at);
  bell.connect(output);
}

// Plaster, stone and glass return a short, bright tail.
export function reception(audio: Audio) {
  const input = audio.createGain(),
    room = audio.createConvolver(),
    wet = audio.createGain();
  room.normalize = false;
  room.buffer = noise(audio, 0.7, (t) => (t < 0.007 ? 0 : 0.05 * Math.exp(-t * 11)), 2);
  wet.gain.value = 0.42;
  input.connect(audio.destination);
  input.connect(room).connect(wet).connect(audio.destination);
  return input;
}

// Building the room takes long enough to delay the first press, so `ready` is
// called when a hand approaches. Browsers stay silent until the press itself.
export function chime() {
  let audio: AudioContext | undefined, room: GainNode | undefined;
  function ready() {
    audio ??= new AudioContext({ latencyHint: 'interactive' });
    room ??= reception(audio);
    return [audio, room] as const;
  }
  const quietly = (action: () => void) => () => {
    try {
      action();
    } catch (error) {
      // Without sound the bell still dips and the call still starts.
      console.warn('The bell has no sound here.', error);
    }
  };
  return {
    ready: quietly(ready),
    strike: quietly(() => {
      const [to, through] = ready();
      if (to.state !== 'running') void to.resume();
      strike(to, through, to.currentTime + 0.004);
    }),
    close: quietly(() => void audio?.close()),
  };
}
