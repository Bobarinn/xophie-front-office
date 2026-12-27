import { framing, sight, standing, type View } from './framing.ts';
import { solarPosition, type SolarDay } from './sun.ts';
import walls from './posters/walls.json' with { type: 'json' };

// A still picture of the room, shown while the room is being built and wherever
// it cannot be drawn. There is one for each part of the day in two shapes, each
// a little wider than any screen needs. The part a screen shows is worked out
// from the same view as the room, so nothing jumps when the room takes over.
// scripts/posters.mjs makes them.
export type Plate = { width: number; height: number; view: View };
export const plates: Record<'wide' | 'tall', Plate> = {
  wide: { width: 1280, height: 800, view: { ...standing, margin: 1.16 } },
  tall: { width: 660, height: 1100, view: { ...standing, raise: 0.1, margin: 1.3 } },
};
export const hours = (Object.keys(walls) as (keyof typeof walls)[]).sort();

// Where the picture goes on a page of this size, before cropping.
export function crop(w: number, h: number, raise: number, plate: Plate) {
  const page = framing(w, h, { ...standing, raise }),
    still = framing(plate.width, plate.height, plate.view);
  let scale = page.focal / still.focal;
  let left = w / 2 - (plate.width / 2) * scale + page.focal * Math.tan(page.yaw - still.yaw),
    top = h / 2 - page.sink - (plate.height / 2 - still.sink) * scale;
  // Unusual screens can reach past an edge. Enlarge it until it covers them.
  const reach = (size: number, from: number, to: number) =>
    Math.max(1, size / 2 / (size / 2 - from), size / 2 / (to - size / 2));
  const grow = Math.max(reach(w, left, left + plate.width * scale), reach(h, top, top + plate.height * scale));
  scale *= grow;
  left = w / 2 + (left - w / 2) * grow;
  top = h / 2 + (top - h / 2) * grow;
  return { left, top, scale };
}

// The hour whose sun stands closest to this one. Near the horizon the light
// changes quickly with height, so height counts for more there.
const suns = hours.map((name) => {
  const minutes = Number(name.slice(0, 2)) * 60 + Number(name.slice(2));
  return { name, sun: solarPosition({ date: '2026-03-20', latitude: 32, longitude: -78.5, utcOffset: -5 }, minutes) };
});
export function nearest(day: SolarDay, minutes: number) {
  const now = solarPosition(day, minutes);
  const height = (el: number) => (el < 8 ? 3 * Math.max(el, -24) : el + 16);
  let best = suns[0],
    least = Infinity;
  for (const one of suns) {
    const across = Math.hypot(one.sun.south - now.south, one.sun.west - now.west) * 57;
    // After dark it makes no difference where the sun is.
    const apart = Math.hypot(height(one.sun.elevation) - height(now.elevation), now.elevation < -16 ? 0 : across);
    if (apart < least) [best, least] = [one, apart];
  }
  return best.name;
}

// A bare piece of the wall behind the words, for its colour.
export function bareWall({ width, height, view }: Plate) {
  const see = sight(width, height, view);
  const a = see([-0.1, 2.35, -2]),
    b = see([0.75, 1.55, -2]);
  return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
}
