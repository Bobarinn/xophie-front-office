// Tileable colour, surface slope and finish maps. All lengths are in metres.
// Generated once, away from the render loop, from a reproducible seed.
export type FinishName = 'oak' | 'stone' | 'plaster' | 'concrete' | 'brass';
export interface Surface {
  width: number;
  height: number;
  colour: Uint8Array<ArrayBuffer>;
  normalFinish: Uint8Array<ArrayBuffer>;
}
export type Surfaces = Record<FinishName, Surface>;
const { abs, floor, sin, sqrt, min, max } = Math;
const clamp = (v: number) => min(1, max(0, v));
const ease = (t: number) => t * t * (3 - 2 * t);
const ramp = (lo: number, hi: number, t: number) => ease(clamp((t - lo) / (hi - lo)));
const byte = (v: number) => min(255, max(0, v + 0.5)) | 0;
const frac = (n: number) => n - floor(n);
const pulse = (v: number, w: number) => max(0, 1 - abs(v) / w);
const tau = Math.PI * 2;

function field(seed: number) {
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const cells = Float32Array.from({ length: 512 * 512 }, () => random() * 2 - 1);
  // Integer cell counts on both axes make the function periodic even when
  // a warp carries a coordinate through the edge of the map.
  function noise(u: number, v: number, nx: number, ny = nx) {
    const x = u * nx,
      y = v * ny;
    const i = floor(x),
      j = floor(y);
    const fx = ease(x - i),
      fy = ease(y - j);
    // All displacement fields stay within one tile of the unit square.
    const x0 = i < 0 ? i + nx : i >= nx ? i - nx : i,
      x1 = x0 === nx - 1 ? 0 : x0 + 1;
    const y0 = j < 0 ? j + ny : j >= ny ? j - ny : j,
      y1 = y0 === ny - 1 ? 0 : y0 + 1;
    const a = cells[x0 + y0 * 512],
      b = cells[x0 + y1 * 512];
    return (a + (cells[x1 + y0 * 512] - a) * fx) * (1 - fy) + (b + (cells[x1 + y1 * 512] - b) * fx) * fy;
  }
  return { noise, random };
}

// The share of its full size at which each map is drawn. The pattern is given
// in metres, so a smaller map shows the same finish with less detail.
let detail = 1;
type Write = (r: number, g: number, b: number, heightMM: number, roughness: number) => void;
type Sample = (u: number, v: number, store: Write) => void;
function draw(across: number, down: number, metersX: number, metersY: number, sample: Sample): Surface {
  const w = across * detail,
    h = down * detail;
  const colour = new Uint8Array(w * h * 4);
  const normalFinish = new Uint8Array(w * h * 4);
  const heights = new Float32Array(w * h);
  let pixel = 0;
  function store(r: number, g: number, b: number, heightMM: number, roughness: number) {
    const k = pixel * 4;
    colour[k] = byte(r);
    colour[k + 1] = byte(g);
    colour[k + 2] = byte(b);
    colour[k + 3] = 255;
    heights[pixel] = heightMM;
    normalFinish[k + 3] = byte(255 * roughness);
  }
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      sample((i + 0.5) / w, (j + 0.5) / h, store);
      pixel++;
    }
  // Height at adjacent texels determines the tangent-space normal. Use
  // the physical texel size on each axis so the relief scales with the cut.
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const p = j * w + i,
        k = p * 4;
      const x =
        ((heights[p + (i ? -1 : w - 1)] - heights[p + (i === w - 1 ? 1 - w : 1)]) * w) /
        (2000 * metersX);
      const y =
        ((heights[p + (j ? -w : w * (h - 1))] - heights[p + (j === h - 1 ? w * (1 - h) : w)]) * h) /
        (2000 * metersY);
      const scale = 127 / sqrt(1 + x * x + y * y);
      normalFinish[k] = byte(128 + x * scale);
      normalFinish[k + 1] = byte(128 + y * scale);
      normalFinish[k + 2] = byte(128 + scale);
    }
  return { width: w, height: h, colour, normalFinish };
}

function oak() {
  const { noise: n, random } = field(712);
  return draw(1536, 1024, 0.84, 2.2, (u, v, put) => {
    // Offset a longitudinal cut through an undulating trunk. A shallow cut
    // produces pointed grain, a deeper cut produces long straight ribbons.
    const drift = 0.016 * n(u, v, 4, 2) + 0.004 * n(u, v, 12, 4) + 0.0011 * n(u, v, 31, 11);
    const x = u + drift;
    const cut = frac(x * 4) - 0.5;
    const depth = 0.23 + 0.13 * n(x, v, 4, 2) + 0.046 * n(x, v, 12, 3);
    const radius = sqrt(cut * cut + depth * depth);
    const growth =
      radius * 62 + n(x, v, 72, 5) * 0.39 + n(x, v, 166, 8) * 0.18 + n(x, v, 368, 42) * 0.064;
    const pores = pulse(frac(growth) - 0.29, 0.18);
    const band = sin(tau * growth) * 0.6 + sin(tau * growth * 2 + 0.36) * 0.19;
    const vessel = pores * ramp(-0.42, 0.55, n(x, v, 505, 204));
    const fiber = n(x, v, 501, 23) * 0.73 + n(x, v, 364, 67) * 0.27;
    const ray = ramp(0.55, 0.84, n(x, v, 286, 126)) * (0.4 + 0.6 * n(x, v, 18, 8));
    const ribbon = n(x, v, 35, 2) * 0.46 + n(x, v, 79, 6) * 0.34 + n(x, v, 164, 7) * 0.2;
    const tint = n(x, v, 10, 2);
    const tooth = random() - 0.5;
    const light = 15 * tint + 16 * ribbon + 9 * band + 13 * fiber - 38 * vessel + 39 * ray + 9 * tooth;
    put(
      216 + light * 0.9,
      182 + light * 1.05,
      141 + light * 1.21 - 4 * tint,
      0.017 * band + 0.021 * fiber - 0.065 * vessel + 0.011 * ray + 0.024 * tooth,
      0.495 + 0.052 * ribbon + 0.048 * fiber + 0.17 * vessel + 0.07 * tooth - 0.05 * ray,
    );
  });
}

function quartzite() {
  const { noise: n, random } = field(1127);
  return draw(2048, 1024, 2.72, 1.36, (u, v, put) => {
    const x = u + 0.053 * n(u, v, 6, 3) + 0.009 * n(u, v, 26, 13);
    const y = v + 0.089 * n(u, v, 4, 2) + 0.03 * n(x, v, 12, 6) + 0.007 * n(u, v, 56, 28);
    const cloud = n(x, y, 9, 5) * 0.62 + n(x, y, 24, 12) * 0.38;
    const shard = n(x, y, 85, 38) * 0.54 + n(u, v, 208, 96) * 0.46;
    const grit = random() - 0.5;
    const chips = n(u, v, 504, 251);
    const bend = n(x, y, 19, 13) * 0.049 + n(x, y, 79, 39) * 0.023 + chips * 0.008;
    // Oblique bedding and a second family of fractures with a branching
    // seam. The quartz and iron deposits differ in both colour and gloss.
    const layer = 2 * x + 3 * y + 0.18 * n(x, y, 8, 6) + bend;
    const d = abs(frac(layer) - 0.46);
    const seam = pulse(d, 0.11) * 0.6 + pulse(d, 0.023) * 0.8 + pulse(d, 0.006);
    const fracture = abs(n(x, y, 6, 4) + 0.052 * shard + 0.018 * chips);
    const branch = pulse(fracture, 0.013) + 0.45 * pulse(fracture, 0.051);
    const mineral = ramp(-0.55, 0.43, n(x + 0.26, y, 10, 6) + 0.17 * shard);
    const veins = (seam * 0.79 + branch * 0.56) * (0.12 + 0.88 * mineral);
    const shell = ramp(0.36, 0.82, shard * 0.48 + chips * 0.54) * (0.35 + 0.65 * mineral);
    const pale = pulse(frac(layer + 0.23 + 0.11 * cloud) - 0.48, 0.042);
    const pit = grit < -0.467 && chips < -0.21 ? random() * 0.8 + 0.2 : 0;
    const value =
      cloud * 16 + shard * 12 + chips * 6 - 40 * veins + 21 * pale + 24 * shell + grit * 10 - pit * 42;
    put(
      225 + value * 0.94,
      218 + value - 2 * mineral,
      202 + value * 1.12 - 4 * mineral,
      0.018 * shard + 0.007 * chips - 0.012 * veins + 0.011 * grit - 0.096 * pit,
      0.258 + 0.032 * cloud + 0.028 * chips + 0.043 * veins + 0.18 * pit - 0.04 * shell,
    );
  });
}

function mineralWall(concrete: boolean) {
  const { noise: n, random } = field(concrete ? 813 : 7285);
  const extent = concrete ? 3.26 : 3.56;
  return draw(1024, 1024, extent, extent, (u, v, put) => {
    const roll = n(u, v, 4) * 0.68 + n(u, v, 8) * 0.32;
    const x = u + 0.059 * roll + 0.004 * n(u, v, 28);
    const y = v + 0.057 * n(u + 0.1, v, 5) + 0.004 * n(u, v, 31);
    const mottling = n(x, y, 15) * 0.6 + n(x, y, 33) * 0.27 + n(x, y, 77) * 0.13;
    const paste = 0.5 * n(x, y, 66) + 0.3 * n(x, y, 148) + 0.2 * n(x, y, 319);
    const trowel = pulse(abs(n(x, y, 13, 19) + paste * 0.055), 0.095) * ramp(0.04, 0.51, mottling);
    const fleck = n(u, v, 449);
    const grit = random() - 0.5;
    const pinhole = grit < -0.472 && fleck < -0.03 ? random() : 0;
    if (concrete) {
      const aggregate = ramp(0.34, 0.83, abs(fleck)) * (fleck < 0 ? -1 : 1);
      const v = 9 * roll + 10 * mottling + 8 * paste + 18 * aggregate + grit * 12 - 37 * pinhole;
      put(
        186 + v,
        180 + v,
        167 + v - 2 * roll,
        0.037 * paste + 0.017 * grit - 0.15 * pinhole + 0.021 * aggregate,
        0.33 + 0.05 * mottling + 0.056 * paste + 0.036 * aggregate + 0.21 * pinhole,
      );
    } else {
      const v = 4 * roll + 6 * mottling + 5 * paste + 2 * fleck + grit * 9 - 21 * pinhole + 2 * trowel;
      put(
        232 + v,
        225 + v,
        212 + v - 2 * roll,
        0.41 * roll +
          0.16 * mottling +
          0.071 * paste +
          0.035 * fleck +
          0.061 * grit -
          0.16 * pinhole +
          0.044 * trowel,
        0.826 + 0.055 * mottling + 0.088 * paste + 0.044 * grit - 0.055 * trowel,
      );
    }
  });
}

function brass() {
  const { noise: n, random } = field(943);
  const lines = Float32Array.from({ length: 512 }, () => random() - 0.5);
  return draw(512, 512, 0.18, 0.14, (u, v, put) => {
    const lathe = lines[floor(v * 512)] * 0.68 + n(u, v, 8, 335) * 0.32;
    const oil = n(u, v, 8) * 0.52 + n(u, v, 32) * 0.31 + n(u, v, 83) * 0.17;
    const age = ramp(0.15, 0.68, oil);
    const l = lathe * 11 + oil * 9 + (random() - 0.5) * 7;
    put(
      216 + l - age * 23,
      166 + l - age * 35,
      96 + l - age * 34,
      lathe * 0.003 + 0.0009 * (random() - 0.5),
      0.155 + 0.082 * lathe + 0.13 * age + 0.05 * oil,
    );
  });
}

export function makeSurface(name: FinishName, size = 1): Surface {
  detail = size;
  switch (name) {
    case 'oak':
      return oak();
    case 'stone':
      return quartzite();
    case 'brass':
      return brass();
    case 'plaster':
      return mineralWall(false);
    case 'concrete':
      return mineralWall(true);
  }
}
