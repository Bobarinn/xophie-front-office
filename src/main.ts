import * as T from 'three/webgpu';
import { generateMaterials, singleBounce } from './materials';
import { visitorCamera } from './camera';
import { lightStudy } from './study';
import { photographic } from './lens';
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
  let timer = 0;
  const camera = visitorCamera(1920, 1200);
  const { key, setLight } = lightStudy(scene, renderer, surfaces);
  const lens = photographic(renderer, scene, camera, key);
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  singleBounce(scene, camera);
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

  function render(minutes: number, w: number, h: number, now: Date) {
    if (w !== width || h !== height) {
      width = w;
      height = h;
      renderer.setSize(w, h, false);
      camera.copy(visitorCamera(w, h));
    }
    const day = solarDay(capturing ? args : clockArgs, now, minutes);
    const sun = solarPosition(day, minutes);
    setLight(sun, exact.checked, lens.look);
    lens.expose(w, h);
    return { day, sun };
  }
  // Air moves slowly and film runs at 24 frames. Repeat the print at about 30
  // and leave the exposure alone until the clock or the window changes.
  let printed = 0,
    pixels = 1;
  function idle(now: number) {
    requestAnimationFrame(idle);
    if (capturing || document.hidden || still.matches || now - printed < 32) return;
    printed = now;
    lens.finish(now / 1000, pixels);
  }
  function frame() {
    clearTimeout(timer);
    if (capturing || document.hidden) return;
    const now = new Date();
    const time = fixed ?? localMinutes(now);
    const ratio = Math.min(devicePixelRatio, 2, 2400 / innerWidth);
    const { day, sun } = render(
      time,
      Math.round(innerWidth * ratio),
      Math.round(innerHeight * ratio),
      now,
    );
    pixels = Math.max(1, (innerHeight * ratio) / 1200);
    lens.finish(still.matches ? 0 : performance.now() / 1000, pixels);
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
    // At real solar speed an update covers less than a screen pixel. Re-read
    // the clock at every tick to avoid drift and catch local date changes.
    if (fixed === null) timer = window.setTimeout(frame, sun.elevation > -16 ? 500 : 5000);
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
    if (event.shiftKey && event.code === 'KeyT' && !event.repeat) {
      review.hidden = !review.hidden;
      if (!review.hidden) slider.focus();
    }
    if (event.key === 'Escape') review.hidden = true;
  });
  if (inReview)
    save.onclick = async () => {
      if (capturing) return;
      capturing = true;
      const controls = review.querySelector('fieldset')!;
      controls.disabled = true;
      const now = new Date();
      try {
        // Two samples per axis keep the one-pixel edges of the slats and
        // the metalwork legible in the 1920 × 1200 comparison frames.
        const proof = document.createElement('canvas');
        proof.width = 1920;
        proof.height = 1200;
        const context = proof.getContext('2d', { alpha: false })!;
        context.imageSmoothingQuality = 'high';
        for (const time of hours) {
          status.value = 'Capturing ' + time;
          render(parseTime(time)!, proof.width * 2, proof.height * 2, now);
          lens.finish(0, 2);
          context.drawImage(canvas, 0, 0, proof.width, proof.height);
          const data = await new Promise<Blob | null>((resolve) =>
            proof.toBlob(resolve, 'image/jpeg', 0.98),
          );
          if (!data) throw Error('Canvas export failed');
          const result = await fetch('/save-study/' + time.replace(':', '') + '.jpg', {
            method: 'POST',
            headers: { 'X-Study': '1' },
            body: data,
          });
          if (!result.ok) throw Error('Start Vite with XOPHIE_REVIEW=1');
        }
        status.value = '6 frames saved';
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
    const measure = async (time: string, w = 2560, h = 1440, frames = 60, part = 'all') => {
      capturing = true;
      try {
        const now = new Date();
        const draw = () => {
          if (part !== 'print') render(parseTime(time)!, w, h, now);
          lens.finish(0, 1);
        };
        if (part === 'print') render(parseTime(time)!, w, h, now);
        return await frameCost(renderer, draw, frames);
      } finally {
        capturing = false;
        frame();
      }
    };
    Object.assign(window, { measure, study: { renderer, scene, camera, lens, frame } });
  }
  document.addEventListener('visibilitychange', frame);
  still.addEventListener('change', frame);
  window.addEventListener('resize', frame);
  frame();
  requestAnimationFrame(idle);
  message.hidden = true;
}
boot().catch((e) => {
  console.error(e);
  message.textContent = 'Preview unavailable. ' + e.message;
});
