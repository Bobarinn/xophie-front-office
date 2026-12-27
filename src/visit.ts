import { callFlow, type Change } from './call';
import { chime } from './chime';
import { Ember, Glide, Spring } from './motion';
import type { View } from './framing';
import type { Voice } from './study';

const travel = 0.005; // metres the plunger moves

type Controls = {
  // The picture. The pointer is followed only while it is over it.
  frame: HTMLElement;
  // Covers the brass bell in the picture. Pointer only, the button does the
  // same for keyboards and screen readers.
  bell: HTMLElement;
  button: HTMLButtonElement;
  still: MediaQueryList;
  changed: (change: Change) => void;
  // Removes every listener when aborted.
  signal: AbortSignal;
};

// Everything a visitor can do in the room, and how the room answers. Nothing
// here draws. `advance` moves time on and says what needs to be redrawn.
export function visit({ frame, bell, button, still, changed, signal }: Controls) {
  const lean = new Glide(0.9),
    raise = new Glide(0.9),
    x = new Glide(0.55),
    y = new Glide(0.55);
  const plunger = new Spring(8, 0.52);
  const glass = new Ember(0.06, 0.22),
    room = new Ember(0.32, 0.65),
    presence = new Ember(0.5, 0.45),
    hover = new Ember(0.07, 0.16);
  const pointer = { x: 0, y: 0 };
  let clear = 0, // how far the picture should be raised
    placed = false,
    over = false,
    held = false,
    pressedUntil = 0,
    level = 0,
    heard = -1e9;
  const sound = chime();
  for (const name of ['pointermove', 'pointerdown', 'focusin'] as const)
    window.addEventListener(name, sound.ready, { once: true, passive: true, signal });

  const call = callFlow((change) => {
    if (change.phase !== 'live') level = 0;
    changed(change);
  });

  function press() {
    pressedUntil = performance.now() + 85;
    sound.strike();
  }
  // The bell, the button and the keyboard all arrive here. Pressing the bell
  // again during a call only makes it ring, as a real one would.
  function ring() {
    press();
    call.ring();
  }

  button.addEventListener('click', (event) => {
    // The second half of a double click must not end the call it just started.
    if (event.detail > 1) return;
    if (call.busy) call.hangUp();
    else ring();
  });
  // Pointing at the button lights the brass too: they are the same bell.
  button.addEventListener('pointerenter', (event) => (over = event.pointerType === 'mouse'));
  button.addEventListener('pointerleave', () => (over = false));
  button.addEventListener('keydown', (event) => {
    if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
  });
  // A mouse rings on the way down, like a finger on the brass. Touch waits for
  // the tap, so a swipe that starts on the bell can still scroll the page.
  let rang = false;
  bell.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    held = true;
    rang = event.pointerType === 'mouse';
    if (rang) ring();
  });
  bell.addEventListener('click', () => {
    if (!rang) ring();
    rang = false;
  });
  for (const name of ['pointerup', 'pointercancel', 'blur'] as const)
    window.addEventListener(name, () => (held = false), { signal });
  bell.addEventListener('pointerenter', (event) => (over = event.pointerType === 'mouse'));
  bell.addEventListener('pointerleave', () => (over = false));
  frame.addEventListener(
    'pointermove',
    (event) => {
      if (event.pointerType !== 'mouse') return;
      const box = frame.getBoundingClientRect();
      pointer.x = Math.max(-1, Math.min(1, (2 * (event.clientX - box.left)) / box.width - 1));
      pointer.y = Math.max(-1, Math.min(1, 1 - (2 * (event.clientY - box.top)) / box.height));
    },
    { passive: true, signal },
  );
  frame.addEventListener('pointerleave', () => (pointer.x = pointer.y = 0), { signal });
  signal.addEventListener('abort', sound.close, { once: true });

  const view: View = { lean: 0, x: 0, y: 0, raise: 0 };
  const voice: Voice = { glass: 0, room: 0, call: 0 };
  const state = { view, voice, press: 0, invite: 0 };
  return {
    state,
    call,
    ring,
    get level() {
      return level;
    },
    setVoiceLevel(value: number) {
      level = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
      if (level > 0.06) heard = performance.now();
    },
    // The share of its height to raise the picture by. The first is a starting
    // position, so nothing moves on arrival.
    setRaise(share: number, atOnce = false) {
      clear = share;
      if (placed && !atOnce) return;
      placed = true;
      raise.rest(share);
      view.raise = share;
    },
    advance(seconds: number, now: number) {
      const motion = !still.matches;
      const down = motion && (held || now < pressedUntil) ? 1 : 0;
      const was = [view.lean, view.x, view.y, view.raise, state.press * 20] as const;
      const lit = [voice.glass, voice.room, voice.call, state.invite] as const;
      if (motion) {
        const near = call.busy ? 1 : 0;
        view.lean = lean.step(near, seconds);
        // Leaning in already moves the room, so sway a little less there.
        const reach = 1 - 0.45 * near;
        view.raise = raise.step(clear, seconds);
        view.x = x.step(pointer.x * reach, seconds);
        view.y = y.step(pointer.y * reach, seconds);
      } else {
        for (const axis of [lean, x, y]) axis.rest(0);
        view.lean = view.x = view.y = 0;
        raise.rest(clear);
        view.raise = clear;
      }
      // Pushed by a finger on the way down, returned by its spring.
      state.press = travel * (motion ? Math.min(1.06, down ? approach(plunger, seconds) : plunger.step(0, seconds)) : 0);
      // Without motion the lamp holds one steady level for as long as she talks.
      const speech = motion ? level : call.phase === 'live' && now - heard < 900 ? 0.55 : 0;
      // She is there before she speaks: a faint glow while she listens.
      voice.call = presence.step(call.phase === 'live' ? 1 : 0, seconds);
      const listening = 0.16 * voice.call;
      const ember = (motion ? glass : room).step(speech, seconds);
      voice.glass = listening + 0.84 * ember;
      voice.room = listening + 0.84 * (motion ? room.step(speech, seconds) : ember);
      state.invite = hover.step(over ? 1 : 0, seconds);
      const differs = (a: readonly number[], b: readonly number[], by: number) =>
        a.some((value, i) => Math.abs(value - b[i]) > by);
      return {
        // Changes below this move nothing by as much as a tenth of a pixel.
        moved: differs(was, [view.lean, view.x, view.y, view.raise, state.press * 20], 2e-5),
        lit: differs(lit, [voice.glass, voice.room, voice.call, state.invite], 1e-6),
      };
    },
  };
}

function approach(plunger: Spring, seconds: number) {
  plunger.speed = 0;
  return (plunger.value += (1 - plunger.value) * (1 - Math.exp(-seconds / 0.011)));
}
