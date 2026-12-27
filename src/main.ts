import * as T from 'three/webgpu';
import { generateMaterials, singleBounce } from './materials';
import { compose, standing, visitorCamera, type View } from './camera';
import { lightStudy, silent, type Voice } from './study';
import { photographic } from './lens';
import { pace } from './pace';
import { visit } from './visit';
import { rehearse } from './rehearsal';
import { bell, counter } from './architecture';
import { clock, hours, localMinutes, parseTime, solarDay, solarPosition } from './sun';

const canvas = document.querySelector('canvas')!;
const message = document.querySelector<HTMLElement>('#message')!;
const args = new URLSearchParams(location.search);
const review = document.querySelector<HTMLDivElement>('#review')!;
const slider = document.querySelector<HTMLInputElement>('#minute')!;
const details = document.querySelector<HTMLOutputElement>('#details')!;
const exact = document.querySelector<HTMLInputElement>('#exact')!;
const status = document.querySelector<HTMLOutputElement>('#status')!;
const save = document.querySelector<HTMLButtonElement>('#export')!;
const inReview = import.meta.env.DEV && args.has('review');

async function boot() {
  const renderer = new T.WebGPURenderer({
    canvas,
    // The lens draws the room into its own multisampled plate.
    antialias: false,
    depth: false,
    alpha: false,
    forceWebGL: args.has('webgl'),
  });
  const [surfaces] = await Promise.all([generateMaterials(), renderer.init()]);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  let fixed = parseTime(args.get('time')) ?? (inReview ? parseTime('17:30') : null);
  let capturing = false;
  const camera = visitorCamera();
  const { key, setLight, plunger, invite } = lightStudy(scene, renderer, surfaces);
  const lens = photographic(renderer, scene, camera, key);
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  singleBounce(scene, camera);
  const target = document.querySelector<HTMLElement>('#bell')!;
  const guest = visit(
    {
      bell: target,
      button: document.querySelector<HTMLButtonElement>('#call')!,
      announce: document.querySelector<HTMLElement>('#announce')!,
    },
    still,
    () => rehearse(guest.call, guest.setVoiceLevel),
  );
  let width = 0,
    height = 0;
  const liveArgs = new URLSearchParams(args);
  liveArgs.delete('review');
  if (!inReview) args.delete('review');
  let clockArgs = args;
  const isGPU = 'isWebGPUBackend' in renderer.backend;
  exact.checked = args.get('solar') === 'exact';
  review.hidden = !(args.has('debug') || inReview);
  save.hidden = !inReview;

  type Pose = { view: View; voice: Voice; press: number; invite: number };
  const neutral: Pose = { view: standing, voice: silent, press: 0, invite: 0 };
  function render(minutes: number, w: number, h: number, now: Date, pose = neutral) {
    if (w !== width || h !== height) {
      width = w;
      height = h;
      renderer.setSize(w, h, false);
    }
    lens.look.focus.value = compose(camera, w, h, pose.view);
    plunger.position.y = -pose.press;
    invite.value = pose.invite;
    const day = solarDay(capturing ? args : clockArgs, now, minutes);
    const sun = solarPosition(day, minutes);
    setLight(sun, exact.checked, lens.look, pose.voice);
    lens.expose(w, h);
    return { day, sun };
  }

  // Lay the clickable area over the bell, never smaller than a fingertip.
  const corner = new T.Vector3();
  function follow() {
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
    const w = Math.max(48, ((right - left) / 2) * innerWidth),
      h = Math.max(48, ((bottom - top) / 2) * innerHeight);
    const cx = (((left + right) / 2 + 1) / 2) * innerWidth,
      cy = (((top + bottom) / 2 + 1) / 2) * innerHeight;
    target.style.width = w.toFixed(1) + 'px';
    target.style.height = h.toFixed(1) + 'px';
    target.style.transform = `translate(${(cx - w / 2).toFixed(1)}px, ${(cy - h / 2).toFixed(1)}px)`;
  }

  function readout(time: number, { day, sun }: ReturnType<typeof render>) {
    const stamp = clock(time);
    document.title = 'Xophie • ' + stamp + ' • ' + (isGPU ? 'WebGPU' : 'WebGL 2');
    slider.value = String(Math.floor(time));
    slider.setAttribute('aria-valuetext', stamp);
    details.value = [
      stamp,
      day.date,
      day.latitude + '° lat',
      day.longitude + '° lon',
      'UTC' + (day.utcOffset >= 0 ? '+' : '') + day.utcOffset,
      'Az ' + sun.azimuth.toFixed(1) + '°',
      'El ' + sun.elevation.toFixed(1) + '°',
    ].join('  ·  ');
    for (const button of review.querySelectorAll<HTMLButtonElement>('button[data-time]')) {
      button.setAttribute(
        'aria-pressed',
        String(button.dataset.time === (fixed === null ? 'now' : stamp)),
      );
    }
  }

  let time = 0, // minutes past midnight in the picture
    reread = 0, // when to look at the clock again
    exposed = 0,
    printed = 0,
    pixels = 1;
  function expose() {
    const now = performance.now();
    const looked = now >= reread;
    const date = new Date();
    if (looked) time = fixed ?? localMinutes(date);
    const ratio = Math.min(devicePixelRatio, 2, 2400 / innerWidth) * tempo.scale;
    const seen = render(time, Math.round(innerWidth * ratio), Math.round(innerHeight * ratio), date, guest.state);
    exposed = now;
    pixels = Math.max(1, (innerHeight * ratio) / 1200);
    follow();
    print(now);
    if (!looked) return;
    readout(time, seen);
    // At real solar speed an update covers less than a screen pixel. Re-read
    // the clock at every tick to avoid drift and catch local date changes.
    reread = fixed !== null ? Infinity : now + (seen.sun.elevation > -16 ? 500 : 5000);
  }
  function print(now: number) {
    printed = now;
    lens.finish(still.matches ? 0 : now / 1000, pixels);
  }
  // Draw now, with a fresh look at the clock and the window.
  function frame() {
    reread = 0;
    if (!capturing && !document.hidden) expose();
  }
  // The room is exposed again only when something in it changed. Between
  // exposures the air and the film move on at about 30 frames a second, which
  // is also enough for the lamp. The camera and the bell get every frame up to
  // 60 a second.
  const tempo = pace();
  let before = 0,
    running = false, // the last exposure was part of a movement
    moved = false,
    lit = false;
  function tick(now: number) {
    requestAnimationFrame(tick);
    const last = before,
      seconds = Math.min((now - last) / 1000, 0.1);
    before = now;
    if (capturing || document.hidden || seconds <= 0) return;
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
  function choose(minutes: number | null) {
    if (!capturing) {
      fixed = minutes;
      frame();
    }
  }
  slider.oninput = () => choose(slider.valueAsNumber);
  exact.onchange = frame;
  for (const time of [...hours, 'now']) {
    const button = document.createElement('button');
    button.textContent = time === 'now' ? 'Local now' : time;
    button.dataset.time = time;
    button.onclick = () => {
      clockArgs = time === 'now' ? liveArgs : args;
      choose(parseTime(time));
    };
    document.querySelector('#times')!.append(button);
  }
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && guest.call.busy) return guest.call.hangUp();
    if (event.shiftKey && event.code === 'KeyT' && !event.repeat) {
      review.hidden = !review.hidden;
      if (!review.hidden) slider.focus();
    }
    if (event.key === 'Escape') review.hidden = true;
  });
  // Two samples per axis keep the one-pixel edges of the slats and the
  // metalwork legible in the 1920 × 1200 comparison frames.
  const proof = document.createElement('canvas');
  async function capture(name: string, minutes: number, pose: Pose, seconds = 0, w = 1920, h = 1200) {
    proof.width = w;
    proof.height = h;
    const context = proof.getContext('2d', { alpha: false })!;
    context.imageSmoothingQuality = 'high';
    render(minutes, w * 2, h * 2, new Date(), pose);
    lens.finish(seconds, (h * 2) / 1200);
    context.drawImage(canvas, 0, 0, w, h);
    const data = await new Promise<Blob | null>((resolve) => proof.toBlob(resolve, 'image/jpeg', 0.98));
    if (!data) throw Error('Canvas export failed');
    const result = await fetch('/save-study/' + name + '.jpg', {
      method: 'POST',
      headers: { 'X-Study': '1' },
      body: data,
    });
    if (!result.ok) throw Error('Start Vite with XOPHIE_REVIEW=1');
  }
  // At the counter, in the middle of a sentence.
  const speaking: Pose = {
    view: { lean: 1, x: 0, y: 0 },
    voice: { glass: 0.72, room: 0.55, call: 1 },
    press: 0,
    invite: 0,
  };
  if (inReview)
    save.onclick = async () => {
      if (capturing) return;
      capturing = true;
      const controls = review.querySelector('fieldset')!;
      controls.disabled = true;
      try {
        for (const [prefix, pose] of [['', neutral], ['live-', speaking]] as const)
          for (const time of hours) {
            status.value = 'Capturing ' + prefix + time;
            await capture(prefix + time.replace(':', ''), parseTime(time)!, pose);
          }
        status.value = '12 frames saved';
      } catch (error) {
        status.value = String(error);
      } finally {
        capturing = false;
        controls.disabled = false;
        frame();
      }
    };
  if (inReview) {
    // measure('09:00', 2560, 1440) from the console. See measure.ts.
    const { frameCost } = await import('./measure');
    const measure = async (time: string, w = 2560, h = 1440, frames = 60, part = 'all', pose = neutral) => {
      capturing = true;
      try {
        const now = new Date();
        const draw = () => {
          if (part !== 'print') render(parseTime(time)!, w, h, now, pose);
          lens.finish(0, 1);
        };
        if (part === 'print') render(parseTime(time)!, w, h, now, pose);
        return await frameCost(renderer, draw, frames);
      } finally {
        capturing = false;
        frame();
      }
    };
    // Hold the page still and save a chosen moment, for looking at motion.
    const shoot = async (shots: { name: string; time: string; pose: Pose; seconds?: number }[], w?: number, h?: number) => {
      capturing = true;
      try {
        for (const s of shots) await capture(s.name, parseTime(s.time)!, s.pose, s.seconds, w, h);
      } finally {
        capturing = false;
        frame();
      }
    };
    Object.assign(window, { measure, shoot, speaking, neutral, study: { renderer, scene, camera, lens, frame, guest, tempo } });
  }
  document.addEventListener('visibilitychange', frame);
  still.addEventListener('change', frame);
  window.addEventListener('resize', frame);
  frame();
  requestAnimationFrame(tick);
  message.hidden = true;
}
boot().catch((e) => {
  console.error(e);
  message.textContent = 'Preview unavailable. ' + e.message;
});
