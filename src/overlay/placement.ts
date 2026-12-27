import { sight, type View } from '../framing.ts';
import { bell, counter, lamp as light, room, type Point } from '../plan.ts';
import { phone } from '../furnishings/layout.ts';

// The words sit on the bare stretch of wall between the passage and the plant.
// Its edges are taken from the room itself, so they hold for any screen, and
// for both places the camera can be.
const jamb: Point = [-0.327, 1.5, -2],
  leaf: Point = [1, 1.6, -1.2], // tip of the leaf that reaches furthest left
  handset: Point = [phone.x, 1.21, phone.z],
  globe: Point = [light[0] + 0.155, light[1], light[2]];

const aim = (w: number, h: number, lean: number, raise = 0) => sight(w, h, { lean, x: 0, y: 0, raise });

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
  const bottom = Math.min(see(handset).y, near(handset).y);
  // The furthest right the globe comes.
  const lamp = Math.max(see(globe).x, near(globe).x);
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
  // The name stands above the title, but nothing stands above a caption.
  const under = Math.max(lean ? 20 : 54, top(right) + 14);
  return { left, top: under, width: right - left, height: Math.max(70, tip.y - under) };
}

// How far to raise the picture so the bell stays above `edge`, in shares of h.
export function clearance(w: number, h: number, lean: number, edge: number) {
  const foot = aim(w, h, lean)([bell[0], counter.height, bell[1] + 0.055]).y;
  return Math.min(0.26, Math.max(0, (foot + 14 - edge) / h));
}

// The area that takes a click on the brass bell, never smaller than a fingertip.
export function bellArea(w: number, h: number, view: View) {
  const see = sight(w, h, view);
  const xs: number[] = [],
    ys: number[] = [];
  for (let i = 0; i < 8; i++) {
    const { x, y } = see([
      bell[0] + (i & 1 ? 0.053 : -0.053),
      counter.height + (i & 2 ? 0.072 : 0),
      bell[1] + (i & 4 ? 0.053 : -0.053),
    ]);
    xs.push(x);
    ys.push(y);
  }
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.min(...ys),
    bottom = Math.max(...ys);
  const width = Math.max(48, right - left),
    height = Math.max(48, bottom - top);
  return { x: (left + right - width) / 2, y: (top + bottom - height) / 2, width, height };
}
