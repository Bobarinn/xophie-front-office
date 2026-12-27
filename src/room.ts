import * as T from 'three/webgpu';
import { appraise } from './appraise';
import { compose, visitorCamera } from './camera';
import { standing, type View } from './framing';
import type { Backend } from './graphics';
import { photographic } from './lens';
import { singleBounce } from './materials';
import { drained } from './measure';
import { spread } from './overlay/lettering';
import { pace } from './pace';
import type { Tier } from './quality';
import { inSlices, pause } from './slices';
import { lightStudy, silent, type Voice } from './study';
import { solarDay, solarPosition } from './sun';
import type { visit } from './visit';
import type { Watch } from './watch';

export type Pose = { view: View; voice: Voice; press: number; invite: number };
export const neutral: Pose = { view: standing, voice: silent, press: 0, invite: 0 };

type Scene = {
  frame: HTMLElement; // sets the size of the picture
  canvas: HTMLCanvasElement;
  guest: ReturnType<typeof visit>;
  still: MediaQueryList;
  watch: Watch;
  backend: Backend;
  tier?: Tier; // chosen by a short speed test if it is not given
  signal: AbortSignal; // stops the work and closes the room
  // The camera has moved.
  moved: (view: View) => void;
  // The part of the picture behind the words, and what to do with its light.
  words: () => { x: number; y: number; w: number; h: number };
  wall: (light: { dark: number; light: number }) => void;
  // The browser took the graphics chip away. Nothing can be drawn any more.
  lost: () => void;
};

// Builds the room and draws it for as long as it is open.
export async function openRoom(options: Scene) {
  const { frame: el, canvas, guest, still, watch, moved: follow, words, wall, signal } = options;
  const renderer = new T.WebGPURenderer({
    canvas,
    // The lens draws the room into its own multisampled plate.
    antialias: false,
    depth: false,
    alpha: false,
    forceWebGL: options.backend === 'webgl',
  });
  signal.addEventListener('abort', () => renderer.dispose(), { once: true });
  await renderer.init();
  signal.throwIfAborted();
  let gone = false; // the graphics chip was taken away
  const report = renderer.onDeviceLost;
  renderer.onDeviceLost = (info) => {
    if (signal.aborted) return;
    report.call(renderer, info);
    gone = true;
    options.lost();
  };
  // The workers draw the textures while the graphics chip is being timed.
  const { tier, finish } = await appraise(renderer, el, options.tier);
  const surfaces = await finish;
  signal.throwIfAborted();
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  const camera = visitorCamera();
  const { key, setLight, plunger, invite, forget } = await inSlices(
    lightStudy(scene, renderer, surfaces, tier),
    signal,
  );
  await pause();
  const lens = photographic(renderer, scene, camera, key, tier);
  singleBounce(scene, camera);
  await pause();

  let held = false, // the page stands still while a tool draws
    exact = watch.args.get('solar') === 'exact',
    width = 0,
    height = 0;
  function render(minutes: number, w: number, h: number, now: Date, pose = neutral) {
    if (w !== width || h !== height) {
      width = w;
      height = h;
      renderer.setSize(w, h, false);
    }
    lens.look.focus.value = compose(camera, w, h, pose.view);
    plunger.position.y = -pose.press;
    invite.value = pose.invite;
    const day = solarDay(held ? watch.review : watch.args, now, minutes);
    const sun = solarPosition(day, minutes);
    setLight(sun, exact, lens.look, pose.voice);
    lens.expose(w, h);
    return { day, sun };
  }

  // Read the wall behind the words from the frame that was just drawn. This
  // waits for the GPU, so it is kept for moments when nothing moves.
  const swatch = document.createElement('canvas');
  swatch.width = 32;
  swatch.height = 24;
  const reader = swatch.getContext('2d', { willReadFrequently: true })!;
  function read(across: number) {
    const { x, y, w, h } = words(),
      scale = canvas.width / across;
    if (w < 1 || h < 1) return;
    reader.drawImage(canvas, x * scale, y * scale, w * scale, h * scale, 0, 0, 32, 24);
    wall(spread(reader.getImageData(0, 0, 32, 24).data));
  }

  // Each finish needs its own shader the first time it is seen, which takes a
  // few milliseconds. Bring the pieces out one at a time in a tiny picture.
  function* unpack() {
    const pieces: T.Object3D[] = [];
    scene.traverse((o) => o instanceof T.Mesh && o.visible && pieces.push(o));
    for (const piece of pieces) piece.visible = false;
    const { date, minutes } = watch.now();
    // The lens looks for the sunbeams in the shadow map, which exists once a
    // piece in the sun has been drawn. Draw one for the reflections first.
    pieces.sort((a, b) => Number(b.receiveShadow) - Number(a.receiveShadow));
    pieces[0].visible = true;
    const day = solarDay(watch.args, date, minutes);
    setLight(solarPosition(day, minutes), exact, lens.look, silent);
    yield;
    for (const piece of pieces) {
      piece.visible = true;
      forget();
      render(minutes, 64, 40, date);
      piece.visible = false;
      yield;
    }
    for (const piece of pieces) piece.visible = true;
    forget();
  }

  let time = 0, // minutes past midnight in the picture
    reread = 0, // when to look at the clock again
    judge = Infinity, // when to look at the wall again
    exposed = 0,
    printed = 0,
    pixels = 1;
  const watching: ((seen: ReturnType<typeof render>, time: number) => void)[] = [];
  // How many device pixels to draw for each pixel of the page.
  const ratio = (across: number) => Math.min(devicePixelRatio, tier.density, tier.across / across) * tempo.scale;
  function expose() {
    const across = el.clientWidth,
      down = el.clientHeight;
    if (!across || !down) return;
    const now = performance.now();
    const looked = now >= reread;
    const { date, minutes } = watch.now();
    if (looked) time = minutes;
    const fine = ratio(across);
    const seen = render(time, Math.round(across * fine), Math.round(down * fine), date, guest.state);
    exposed = now;
    pixels = Math.max(1, (down * fine) / 1200);
    follow(guest.state.view);
    print(now);
    if (now >= judge && !running) {
      judge = now + 20000;
      read(across);
    }
    if (!looked) return;
    for (const tell of watching) tell(seen, time);
    // At real solar speed an update covers less than a screen pixel. Re-read
    // the clock at every tick to avoid drift and catch local date changes.
    reread = watch.fixed !== null ? Infinity : now + (seen.sun.elevation > -16 ? tier.daylight : 5000);
  }
  function print(now: number) {
    printed = now;
    lens.finish(still.matches ? 0 : now / 1000, pixels);
  }
  // Draw now, with a fresh look at the clock, the window and the wall.
  function frame() {
    reread = 0;
    if (open) judge = 0;
    if (!held && !gone && !document.hidden && inView) expose();
  }
  // The room is exposed again only when something in it changed. Between
  // exposures the air and the film move on at 16 to 33 frames a second, and the
  // lamp at 33. The camera and the bell get every frame up to
  // 60 a second.
  const tempo = pace();
  let before = 0,
    inView = true, // some of the picture is on the screen
    running = false, // the last exposure was part of a movement
    moved = false,
    lit = false,
    next = 0,
    open = false; // the first picture has been drawn
  function tick(now: number) {
    if (gone) return;
    next = requestAnimationFrame(tick);
    const last = before,
      seconds = Math.min((now - last) / 1000, 0.1);
    before = now;
    if (held || document.hidden || !inView || seconds <= 0) return;
    const change = guest.advance(seconds, now);
    moved ||= change.moved;
    lit ||= change.lit;
    const since = now - exposed;
    if ((moved && since > 13) || (lit && since > 30) || performance.now() >= reread) {
      if (moved && running) tempo.moving(since);
      running = moved;
      moved = lit = false;
      expose();
      return;
    }
    if (since > 100) {
      running = false;
      tempo.resting(now - last);
    }
    if (!still.matches && now - printed > tier.film) print(now);
  }

  await inSlices(unpack(), signal);
  // Shadows are drawn at most once for each refresh of the screen. Without this
  // the metal would reflect a floor lit as if there were no blinds.
  await new Promise(requestAnimationFrame);
  signal.throwIfAborted();
  document.addEventListener('visibilitychange', frame, { signal });
  still.addEventListener('change', frame, { signal });
  const sized = new ResizeObserver(frame);
  sized.observe(el);
  // Nothing is drawn while the picture is scrolled off the screen.
  const onScreen = new IntersectionObserver(([entry]) => {
    const was = inView;
    inView = entry.isIntersecting;
    if (inView && !was) frame();
  });
  onScreen.observe(el);
  signal.addEventListener(
    'abort',
    () => {
      sized.disconnect();
      onScreen.disconnect();
      cancelAnimationFrame(next);
    },
    { once: true },
  );
  frame();
  await drained(renderer);
  signal.throwIfAborted();
  if (gone) throw Error('The graphics chip was lost');
  // Again, now that every shader is ready, to read the wall without a wait.
  open = true;
  frame();
  next = requestAnimationFrame(tick);

  return {
    renderer,
    scene,
    camera,
    lens,
    tempo,
    tier,
    canvas,
    render,
    frame,
    backend: 'isWebGPUBackend' in renderer.backend ? 'WebGPU' : 'WebGL 2',
    // Look at the wall again shortly, once the camera has settled.
    judgeSoon() {
      judge = performance.now() + 1200;
    },
    onLook(tell: (typeof watching)[number]) {
      watching.push(tell);
    },
    get exact() {
      return exact;
    },
    set exact(value: boolean) {
      exact = value;
      frame();
    },
    get held() {
      return held;
    },
    set held(value: boolean) {
      held = value;
      if (!value) frame();
    },
  };
}
export type Room = Awaited<ReturnType<typeof openRoom>>;
