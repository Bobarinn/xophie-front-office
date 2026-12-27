import * as T from 'three/webgpu';
import { compose, visitorCamera } from '../camera';
import { bell, counter, lampCentre, room } from '../architecture';
import { phone } from '../furnishings/layout';

// The words sit on the bare stretch of wall between the passage and the plant.
// Its edges are taken from the room itself, so they hold for any screen, and
// for both places the camera can be.
type V = [number, number, number];
const jamb: V = [-0.327, 1.5, -2],
  leaf: V = [1, 1.6, -1.2], // tip of the leaf that reaches furthest left
  handset: V = [phone.x, 1.21, phone.z],
  globe: V = [lampCentre.x + 0.155, lampCentre.y, lampCentre.z];

const scout = visitorCamera();
const point = new T.Vector3();

function aim(w: number, h: number, lean: number, raise = 0) {
  compose(scout, w, h, { lean, x: 0, y: 0, raise });
  return ([x, y, z]: V) => {
    point.set(x, y, z).project(scout);
    return { x: ((point.x + 1) / 2) * w, y: ((1 - point.y) / 2) * h };
  };
}

// The bare wall as seen from one place: `top` is where the ceiling meets it at
// a given distance across the picture. That line falls to the right.
function wall(w: number, h: number, lean: number, raise: number) {
  const see = aim(w, h, lean, raise);
  const gap = w < 600 ? 10 : Math.max(18, w * 0.018);
  const tip = see(leaf);
  return {
    see,
    gap,
    left: Math.max(20, see(jamb).x + gap),
    tip,
    top(across: number) {
      let from = -0.6,
        to = room.width / 2;
      for (let i = 0; i < 14; i++) {
        const x = (from + to) / 2;
        if (see([x, room.height, -2]).x < across) from = x;
        else to = x;
      }
      return see([from, room.height, -2]).y;
    },
  };
}

// wide     everything on the wall, the record of the call over the window
// low      the same on a phone held sideways, with less said
// stacked  the title on the wall, the rest on a sheet at the bottom
export type Layout = 'wide' | 'low' | 'stacked';

export function place(w: number, h: number) {
  const { see, gap, left, tip, top } = wall(w, h, 0, 0);
  const right = tip.x + 6 - gap * 0.5;
  const near = aim(w, h, 1);
  // The furthest right the globe comes. Recompute both, as they share a camera.
  const lampNear = near(globe).x,
    phoneNear = near(handset).y;
  aim(w, h, 0);
  const bottom = Math.min(see(handset).y, phoneNear);
  const lamp = Math.max(see(globe).x, lampNear);
  const layout: Layout =
    h < 500 && w > h * 1.5
      ? 'low'
      : w >= 1080 && right - left >= 270 && w - lamp >= 280
        ? 'wide'
        : 'stacked';
  const under = top(right);
  return { layout, left, top: under, width: right - left, height: Math.max(0, bottom - under), lamp };
}

// Where a line of large type fits when the rest is on the sheet.
export function onWall(w: number, h: number, lean: number, raise: number) {
  const { left, tip, top } = wall(w, h, lean, raise);
  // The title may pass a little way above the leaf. Captions run to more lines.
  const right = Math.min(w - 20, Math.max(tip.x + (lean ? -4 : 36), left + 192));
  const under = Math.max(20, top(right) + 14);
  return { left, top: under, width: right - left, height: Math.max(70, tip.y - under) };
}

// How far to raise the picture so the bell stays above `edge`, in shares of h.
export function clearance(w: number, h: number, lean: number, edge: number) {
  const foot = aim(w, h, lean)([bell[0], counter.height, bell[1] + 0.055]).y;
  return Math.min(0.26, Math.max(0, (foot + 14 - edge) / h));
}
