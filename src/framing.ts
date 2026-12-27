import type { Point } from './plan.ts';

// Where a visitor stands, and where they lean in to the counter once they ring.
// `sink` shows more of the picture below the horizon without tilting the
// camera, so walls stay upright. `subject` is the distance held in focus.
const visitor = { at: [-0.975, 1.56, 1.815], wide: -0.443, tall: -0.5, sink: 0.097, subject: 2.2 };
const counter = { at: [-0.47, 1.215, 1.05], wide: -0.41, tall: -0.47, sink: -0.045, subject: 1.3 };

// The pointer moves the visitor's head by this much, in metres.
const sway = { x: 0.045, y: 0.022, hold: 0.62 };

// `raise` moves the picture up by a share of its height, to keep the bell clear
// of anything laid over the bottom edge on a narrow screen. `margin` takes in
// more on every side, for a still picture that is cropped later.
export type View = { lean: number; x: number; y: number; raise: number; margin?: number };
export const standing: View = { lean: 0, x: 0, y: 0, raise: 0 };

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

// Position and lens for a picture of this size. `focal` and `sink` are in the
// same units as the height.
export function framing(width: number, height: number, view: View) {
  const aspect = width / height,
    t = clamp((aspect - 0.52) / (1.32 - 0.52), 0, 1),
    landscape = t * t * (3 - 2 * t);
  const between = (pick: (pose: typeof visitor) => number) => lerp(pick(visitor), pick(counter), view.lean);
  const subject = between((p) => p.subject);
  const facing = between((p) => lerp(p.tall, p.wide, landscape));
  const dx = view.x * sway.x,
    dy = view.y * sway.y;
  const half = (clamp(50 * Math.pow(1.6 / aspect, 0.56), 41, 70) * Math.PI) / 360;
  const reach = Math.tan(half) * (view.margin ?? 1);
  const focal = height / (2 * reach);
  return {
    fov: (Math.atan(reach) * 360) / Math.PI,
    at: [
      between((p) => p.at[0]) + dx * Math.cos(facing),
      between((p) => p.at[1]) + dy,
      between((p) => p.at[2]) - dx * Math.sin(facing),
    ] as Point,
    // Turn back toward the bell as the head moves, so it stays nearly still and
    // the room slides behind it.
    yaw: facing + (dx / subject) * sway.hold,
    sink: (between((p) => p.sink) + view.raise) * height + (dy / subject) * sway.hold * focal,
    focal,
    subject,
  };
}

// Where a point of the room falls in the picture, from the top left.
export function sight(width: number, height: number, view: View) {
  const { at, yaw, sink, focal } = framing(width, height, view);
  const cos = Math.cos(yaw),
    sin = Math.sin(yaw);
  return ([x, y, z]: Point) => {
    const dx = x - at[0],
      dz = z - at[2];
    const scale = focal / -(dx * sin + dz * cos);
    return { x: width / 2 + (dx * cos - dz * sin) * scale, y: height / 2 - sink - (y - at[1]) * scale };
  };
}
