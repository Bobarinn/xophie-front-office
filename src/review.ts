import { neutral, type Pose, type Room } from './room';
import { clock, hours, parseTime } from './sun';
import type { FrontOffice } from './front-office';
import type { Watch } from './watch';
import './review.css';

// At the counter, in the middle of a sentence.
const speaking: Pose = {
  view: { lean: 1, x: 0, y: 0, raise: 0 },
  voice: { glass: 0.72, room: 0.55, call: 1 },
  press: 0,
  invite: 0,
};

// The hidden time scrubber, and in a local review the frame export as well.
export async function scrubber(room: Room, watch: Watch, office: FrontOffice, inReview: boolean) {
  const panel = document.createElement('div');
  panel.className = 'study';
  panel.innerHTML = `<fieldset aria-label="Sun study">
    <output data-id="details" aria-live="off"></output>
    <input type="range" min="0" max="1439" step="1" aria-label="Local time" />
    <div data-id="times"></div>
    <label><input type="checkbox" /> Exact solar angles</label>
    <button type="button" data-id="export" hidden>Render review frames</button>
    <output data-id="status"></output>
  </fieldset>`;
  const find = <E extends HTMLElement>(name: string) => panel.querySelector<E>(name)!;
  const slider = find<HTMLInputElement>('[type=range]'),
    exact = find<HTMLInputElement>('[type=checkbox]'),
    details = find<HTMLOutputElement>('[data-id=details]'),
    times = find('[data-id=times]'),
    save = find<HTMLButtonElement>('[data-id=export]'),
    status = find<HTMLOutputElement>('[data-id=status]'),
    controls = find<HTMLFieldSetElement>('fieldset');
  document.body.append(panel);

  function choose(minutes: number | null, today = false) {
    if (room.held) return;
    watch.set(minutes, today);
    room.frame();
  }
  slider.oninput = () => choose(slider.valueAsNumber);
  exact.checked = room.exact;
  exact.onchange = () => (room.exact = exact.checked);
  for (const time of [...hours, 'now']) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = time === 'now' ? 'Local now' : time;
    button.dataset.time = time;
    button.onclick = () => choose(parseTime(time), time === 'now');
    times.append(button);
  }
  room.onLook(({ day, sun }, time) => {
    const stamp = clock(time);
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
      room.backend,
    ].join('   ');
    for (const button of times.querySelectorAll('button'))
      button.setAttribute(
        'aria-pressed',
        String(button.dataset.time === (watch.fixed === null ? 'now' : stamp)),
      );
  });
  room.frame();

  if (inReview) {
    // Two samples per axis keep the one-pixel edges of the slats and the
    // metalwork legible in the 1920 × 1200 comparison frames.
    const proof = document.createElement('canvas');
    async function capture(name: string, time: string, pose: Pose, seconds = 0, w = 1920, h = 1200) {
      proof.width = w;
      proof.height = h;
      const context = proof.getContext('2d', { alpha: false })!;
      context.imageSmoothingQuality = 'high';
      room.render(parseTime(time)!, w * 2, h * 2, new Date(), pose);
      room.lens.finish(seconds, (h * 2) / 1200);
      context.drawImage(room.canvas, 0, 0, w, h);
      const data = await new Promise<Blob | null>((resolve) => proof.toBlob(resolve, 'image/jpeg', 0.98));
      if (!data) throw Error('Canvas export failed');
      const result = await fetch('/save-study/' + name + '.jpg', {
        method: 'POST',
        headers: { 'X-Study': '1' },
        body: data,
      });
      if (!result.ok) throw Error('Start Vite with XOPHIE_REVIEW=1');
    }
    // Hold the page still while a tool draws.
    async function alone<R>(work: () => Promise<R>) {
      room.held = true;
      try {
        return await work();
      } finally {
        room.held = false;
      }
    }
    save.hidden = false;
    save.onclick = async () => {
      if (room.held) return;
      controls.disabled = true;
      try {
        await alone(async () => {
          for (const [prefix, pose] of [['', neutral], ['live-', speaking]] as const)
            for (const time of hours) {
              status.value = 'Capturing ' + prefix + time;
              await capture(prefix + time.replace(':', ''), time, pose);
            }
        });
        status.value = '12 frames saved';
      } catch (error) {
        status.value = String(error);
      } finally {
        controls.disabled = false;
      }
    };
    // measure('09:00', 2560, 1440) from the console. See measure.ts.
    const { frameCost } = await import('./measure');
    const measure = (time: string, w = 2560, h = 1440, frames = 60, part = 'all', pose = neutral) =>
      alone(async () => {
        const now = new Date();
        const expose = () => room.render(parseTime(time)!, w, h, now, pose);
        if (part === 'print') expose();
        return frameCost(
          room.renderer,
          () => {
            if (part !== 'print') expose();
            room.lens.finish(0, 1);
          },
          frames,
        );
      });
    // Save chosen moments, for looking at motion.
    const shoot = (shots: { name: string; time: string; pose: Pose; seconds?: number }[], w?: number, h?: number) =>
      alone(async () => {
        for (const s of shots) await capture(s.name, s.time, s.pose, s.seconds, w, h);
      });
    Object.assign(window, { measure, shoot, speaking, neutral, study: { room, watch, office } });
  }

  return {
    toggle() {
      panel.hidden = !panel.hidden;
      if (!panel.hidden) slider.focus();
    },
    hide() {
      panel.hidden = true;
    },
    remove: () => panel.remove(),
  };
}
