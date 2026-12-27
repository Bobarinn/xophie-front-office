// Three ways to draw the same room. They share the light, the materials and
// the composition. Nearly all of the cost of a frame is in its pixels, so the
// size of the picture is what sets them apart. Sampling an effect less saves
// under a tenth, and is mostly for the smaller memory and screen of a phone.
export type Tier = {
  name: 'full' | 'balanced' | 'light';
  density: number; // most device pixels per page pixel
  across: number; // most pixels across the picture
  shadow: number; // width of the sun's shadow map
  soft: number; // samples in the edge of a shadow
  beam: number; // steps along a view ray through the sunbeams
  blur: number; // samples in the depth of field
  motes: number;
  mirror: number; // size of the reflections, as a share of full
  probe: number; // width of each face of the map the metal reflects
  finish: number; // size of the generated textures, as a share of full
  film: number; // milliseconds between two pictures of dust and grain
  daylight: number; // milliseconds between two looks at the clock
};

export const tiers: Record<Tier['name'], Tier> = {
  full: {
    name: 'full', density: 2, across: 2400, shadow: 4096, soft: 18, beam: 12, blur: 13,
    motes: 900, mirror: 1, probe: 256, finish: 1, film: 30, daylight: 500,
  },
  balanced: {
    name: 'balanced', density: 1.5, across: 1920, shadow: 4096, soft: 15, beam: 10, blur: 11,
    motes: 900, mirror: 0.85, probe: 256, finish: 1, film: 30, daylight: 1000,
  },
  light: {
    name: 'light', density: 1.75, across: 900, shadow: 2048, soft: 7, beam: 7, blur: 8,
    motes: 350, mirror: 0.75, probe: 128, finish: 0.5, film: 60, daylight: 2000,
  },
};

export const named = (name: string | null) => (name && Object.hasOwn(tiers, name) ? tiers[name as Tier['name']] : undefined);

// The time in milliseconds that a frame takes on an Apple M2, on which the
// stopwatch in appraise.ts reads `reference`. Measured with ?review=1.
const reference = 0.212;
const cost: Record<Tier['name'], [fixed: number, perMegapixel: number]> = {
  full: [4, 2.6],
  balanced: [3.9, 2.5],
  light: [3.7, 2.4],
};
const budget = 15.5; // leaves a little of the 16.7 ms for the page itself

export const pixels = ({ density, across }: Tier, w: number, h: number, ratio: number) =>
  w * h * Math.min(ratio, density, across / w) ** 2;

export function frameTime(tier: Tier, reading: number, w: number, h: number, ratio: number) {
  const [fixed, each] = cost[tier.name];
  return (reading / reference) * (fixed + (each * pixels(tier, w, h, ratio)) / 1e6);
}

// The finest level that can draw a moving picture 60 times a second.
export const choose = (reading: number, w: number, h: number, ratio: number) =>
  [tiers.full, tiers.balanced].find((tier) => frameTime(tier, reading, w, h, ratio) <= budget) ?? tiers.light;
