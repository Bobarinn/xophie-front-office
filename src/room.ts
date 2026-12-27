import * as T from 'three/webgpu';
import { generateMaterials, singleBounce } from './materials';
import { compose, standing, visitorCamera, type View } from './camera';
import { lightStudy, silent, type Voice } from './study';
import { photographic } from './lens';
import { pace } from './pace';
import { bell, counter } from './architecture';
import { solarDay, solarPosition } from './sun';
import { spread } from './overlay/lettering';
import type { visit } from './visit';
import type { Watch } from './watch';

export type Pose = { view: View; voice: Voice; press: number; invite: number };
export const neutral: Pose = { view: standing, voice: silent, press: 0, invite: 0 };

type Scene = {
  frame: HTMLElement; // sets the size of the picture
  canvas: HTMLCanvasElement;
  brass: HTMLElement; // laid over the bell
  guest: ReturnType<typeof visit>;
  still: MediaQueryList;
  watch: Watch;
  webgl: boolean;
  // The part of the picture behind the words, and what to do with its light.
  words: () => { x: number; y: number; w: number; h: number };
  wall: (light: { dark: number; light: number }) => void;
};

// Builds the room and draws it for as long as it is open.
export async function openRoom({ frame: el, canvas, brass, guest, still, watch, webgl, words, wall }: Scene) {
  const renderer = new T.WebGPURenderer({
    canvas,
    // The lens draws the room into its own multisampled plate.
    antialias: false,
    depth: false,
    alpha: false,
    forceWebGL: webgl,
  });
  const [surfaces] = await Promise.all([generateMaterials(), renderer.init()]);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  const camera = visitorCamera();
  const { key, setLight, plunger, invite } = lightStudy(scene, renderer, surfaces);
  const lens = photographic(renderer, scene, camera, key);
  singleBounce(scene, camera);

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

  // Lay the clickable area over the bell, never smaller than a fingertip.
  const corner = new T.Vector3();
  function follow(across: number, down: number) {
    let left = Infinity,
      right = -Infinity,
      top = Infinity,
      bottom = -Infinity;
    for (let i = 0; i < 8; i++) {
      corner
        .set(
          bell[0] + (i & 1 ? 0.053 : -0.053),
          counter.height + (i & 2 ? 0.072 : 0),
          bell[1] + (i & 4 ? 0.053 : -0.053),
        )
        .project(camera);
      left = Math.min(left, corner.x);
      right = Math.max(right, corner.x);
      top = Math.min(top, -corner.y);
      bottom = Math.max(bottom, -corner.y);
    }
    const w = Math.max(48, ((right - left) / 2) * across),
      h = Math.max(48, ((bottom - top) / 2) * down);
    const cx = (((left + right) / 2 + 1) / 2) * across,
      cy = (((top + bottom) / 2 + 1) / 2) * down;
    brass.style.width = w.toFixed(1) + 'px';
    brass.style.height = h.toFixed(1) + 'px';
    brass.style.transform = `translate(${(cx - w / 2).toFixed(1)}px, ${(cy - h / 2).toFixed(1)}px)`;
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

  let time = 0, // minutes past midnight in the picture
    reread = 0, // when to look at the clock again
    judge = 0, // when to look at the wall again
    exposed = 0,
    printed = 0,
    pixels = 1;
  const watching: ((seen: ReturnType<typeof render>, time: number) => void)[] = [];
  function expose() {
    const across = el.clientWidth,
      down = el.clientHeight;
    if (!across || !down) return;
    const now = performance.now();
    const looked = now >= reread;
    const { date, minutes } = watch.now();
    if (looked) time = minutes;
    const ratio = Math.min(devicePixelRatio, 2, 2400 / across) * tempo.scale;
    const seen = render(time, Math.round(across * ratio), Math.round(down * ratio), date, guest.state);
    exposed = now;
    pixels = Math.max(1, (down * ratio) / 1200);
    follow(across, down);
    print(now);
    if (now >= judge && !running) {
      judge = now + 20000;
      read(across);
    }
    if (!looked) return;
    for (const tell of watching) tell(seen, time);
    // At real solar speed an update covers less than a screen pixel. Re-read
    // the clock at every tick to avoid drift and catch local date changes.
    reread = watch.fixed !== null ? Infinity : now + (seen.sun.elevation > -16 ? 500 : 5000);
  }
  function print(now: number) {
    printed = now;
    lens.finish(still.matches ? 0 : now / 1000, pixels);
  }
  // Draw now, with a fresh look at the clock, the window and the wall.
  function frame() {
    reread = judge = 0;
    if (!held && !document.hidden) expose();
  }
  // The room is exposed again only when something in it changed. Between
  // exposures the air and the film move on at about 30 frames a second, which
  // is also enough for the lamp. The camera and the bell get every frame up to
  // 60 a second.
  const tempo = pace();
  let before = 0,
    running = false, // the last exposure was part of a movement
    moved = false,
    lit = false,
    next = 0;
  function tick(now: number) {
    next = requestAnimationFrame(tick);
    const last = before,
      seconds = Math.min((now - last) / 1000, 0.1);
    before = now;
    if (held || document.hidden || seconds <= 0) return;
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
    if (!still.matches && now - printed > 30) print(now);
  }

  const closing = new AbortController();
  const { signal } = closing;
  document.addEventListener('visibilitychange', frame, { signal });
  still.addEventListener('change', frame, { signal });
  const sized = new ResizeObserver(frame);
  sized.observe(el);
  frame();
  next = requestAnimationFrame(tick);

  return {
    renderer,
    scene,
    camera,
    lens,
    tempo,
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
    close() {
      closing.abort();
      sized.disconnect();
      cancelAnimationFrame(next);
      renderer.dispose();
    },
  };
}
export type Room = Awaited<ReturnType<typeof openRoom>>;
