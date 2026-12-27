import { atOnce } from './slices.ts';

// Diffuse light transport inside the room, solved on the CPU. The enclosure is
// cut into patches a few tens of centimetres wide. Their view of each other is
// fixed, so it is measured once. When the sun moves, only the light landing on
// each patch changes and a few matrix products carry it around the room.
//
// Nothing here depends on three.js. The result is an ambient cube at each point
// of a coarse grid: the irradiance on six axis-aligned faces.
type V3 = readonly [number, number, number];

export const grid = { nx: 16, ny: 9, nz: 12 } as const;
export const bounds = { min: [-2.5, 0, -2], max: [2.5, 2.74, 2] } as const;
// Vertical extent and width of the glazing in metres.
export const aperture = { x: 2.5, y0: 0.52, y1: 2.45, z0: -1.55, z1: 1.75 } as const;
const slats = { chord: 0.052, pitch: 0.059, tilt: 0.17, edge: 0.0024 };

// Share of a parallel beam that clears the slats. The slope is the climb of
// the ray per metre towards the window.
export function clearance(slope: number) {
  return Math.max(0, 1 - (slats.chord * Math.abs(slope + slats.tilt) + slats.edge) / slats.pitch);
}

const albedo = {
  lime: [0.79, 0.752, 0.69],
  ceiling: [0.8, 0.762, 0.7],
  concrete: [0.46, 0.437, 0.4],
  stone: [0.73, 0.69, 0.61],
  oak: [0.52, 0.375, 0.245],
  blinds: [0.3, 0.26, 0.2],
  passage: [0.2, 0.16, 0.12],
} as const satisfies Record<string, V3>;

// The counter bends around a point 3.45 m behind it. Five boxes follow the arc
// closely enough to block light at the scale of a patch.
const blocks = Array.from({ length: 5 }, (_, i) => {
  const x = 0.33 + (i - 2) * 0.45;
  const sag = 3.45 - Math.sqrt(3.45 ** 2 - (x - 0.33) ** 2);
  return { x0: x - 0.225, x1: x + 0.225, y0: 0, y1: 1.03, z0: -0.5 - sag, z1: 0.13 - sag };
});

function blocked(a: V3, b: V3) {
  for (const q of blocks) {
    let near = 0.0005,
      far = 0.9995;
    const lo = [q.x0, q.y0, q.z0],
      hi = [q.x1, q.y1, q.z1];
    for (let k = 0; k < 3; k++) {
      const d = b[k] - a[k];
      if (Math.abs(d) < 1e-9) {
        if (a[k] <= lo[k] || a[k] >= hi[k]) far = -1;
        continue;
      }
      const t0 = (lo[k] - a[k]) / d,
        t1 = (hi[k] - a[k]) / d;
      near = Math.max(near, Math.min(t0, t1));
      far = Math.min(far, Math.max(t0, t1));
    }
    if (far - near > 0.0004) return true;
  }
  return false;
}
const inside = (p: V3) =>
  blocks.some((q) => p[0] > q.x0 && p[0] < q.x1 && p[1] < q.y1 && p[2] > q.z0 && p[2] < q.z1);

type Kind = 'surface' | 'sky' | 'ground' | 'blinds' | 'passage';
interface Patch {
  at: V3;
  normal: V3;
  area: number;
  size: V3; // Half extents, for sampling a narrow beam across the patch.
  tint: V3;
  kind: Kind;
}

export function enclosure() {
  const list: Patch[] = [];
  // Rectangles are given by a corner and two edges along the world axes.
  function sheet(origin: V3, u: V3, v: V3, normal: V3, step: number, pick: (p: V3) => [V3, Kind[]] | null) {
    const lu = Math.hypot(...u),
      lv = Math.hypot(...v);
    const nu = Math.max(1, Math.round(lu / step)),
      nv = Math.max(1, Math.round(lv / step));
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const s = (i + 0.5) / nu,
          t = (j + 0.5) / nv;
        const at = origin.map((o, k) => o + u[k] * s + v[k] * t) as unknown as V3;
        const chosen = pick(at);
        if (!chosen) continue;
        const [tint, kinds] = chosen;
        const size = u.map((a, k) => Math.abs(a) / nu / 2 + Math.abs(v[k]) / nv / 2) as unknown as V3;
        for (const kind of kinds) list.push({ at, normal, size, area: (lu * lv) / nu / nv, tint, kind });
      }
  }
  const plain = (tint: V3) => (): [V3, Kind[]] => [tint, ['surface']];
  const W = 5,
    H = 2.74,
    D = 4;
  sheet([-2.5, 0, -2], [W, 0, 0], [0, 0, D], [0, 1, 0], 0.36, (p) => (inside([p[0], 0.5, p[2]]) ? null : [albedo.concrete, ['surface']]));
  sheet([-2.5, H, -2], [W, 0, 0], [0, 0, D], [0, -1, 0], 0.42, plain(albedo.ceiling));
  sheet([-2.5, 0, -2], [0, 0, D], [0, H, 0], [1, 0, 0], 0.42, plain(albedo.lime));
  sheet([-2.5, 0, 2], [W, 0, 0], [0, H, 0], [0, 0, -1], 0.42, plain(albedo.lime));
  sheet([-2.5, 0, -2], [W, 0, 0], [0, H, 0], [0, 0, 1], 0.34, ([x, y]) => {
    if (x < -1.53) return [albedo.oak, ['surface']];
    if (Math.hypot(x + 0.885, Math.max(0, y - 1.83)) < 0.54) return [albedo.passage, ['passage']];
    return [albedo.lime, ['surface']];
  });
  sheet([2.5, 0, -2], [0, 0, D], [0, H, 0], [-1, 0, 0], 0.32, ([, y, z]) =>
    y > aperture.y0 && y < aperture.y1 && z > aperture.z0 && z < aperture.z1
      ? [albedo.blinds, ['sky', 'ground', 'blinds']]
      : [albedo.lime, ['surface']],
  );
  for (const q of blocks) {
    const w = q.x1 - q.x0,
      d = q.z1 - q.z0;
    sheet([q.x0, q.y1, q.z0], [w, 0, 0], [0, 0, d], [0, 1, 0], 0.22, plain(albedo.stone));
    sheet([q.x0, 0, q.z1], [w, 0, 0], [0, q.y1, 0], [0, 0, 1], 0.32, plain(albedo.oak));
    sheet([q.x0, 0, q.z0], [w, 0, 0], [0, q.y1, 0], [0, 0, -1], 0.45, plain(albedo.oak));
  }
  for (const side of [0, 4]) {
    const q = blocks[side],
      x = side ? q.x1 : q.x0;
    sheet([x, 0, q.z0], [0, 0, q.z1 - q.z0], [0, q.y1, 0], [side ? 1 : -1, 0, 0], 0.32, plain(albedo.oak));
  }
  return list;
}

// Looking out, a ray that climbs passes between the slats to the sky and one
// that drops finds the ground. The remainder is stopped by the slats.
function gate(kind: Kind, from: V3, to: V3) {
  if (kind === 'surface' || kind === 'passage') return 1;
  const slope = (to[1] - from[1]) / Math.max(1e-3, Math.hypot(to[0] - from[0], to[2] - from[2]));
  const open = clearance(slope);
  if (kind === 'blinds') return 1 - open;
  const up = Math.max(0, Math.min(1, slope * 9 + 0.5));
  return open * (kind === 'sky' ? up : 1 - up);
}

export interface Lamp {
  at: V3;
  aim?: V3; // Unit vector. Omitted for a source that radiates evenly.
  cos?: readonly [outer: number, inner: number];
  reach: number;
  colour: V3;
}
export interface Sources {
  beam: { towards: V3; colour: V3; spread: number };
  sky: V3; // Radiance.
  ground: V3;
  passage: V3; // Radiosity seen through the arch.
  lamps: Lamp[];
}

export const bounceSolver = () => atOnce(measureRoom());

// Measures what each patch can see of the others, a few rows at a time.
export function* measureRoom() {
  const patches = enclosure();
  const count = patches.length;
  // Share of the view from patch i that is filled by patch j.
  const view = new Float32Array(count * count);
  for (let i = 0; i < count; i++) {
    if (i % 32 === 0) yield;
    const a = patches[i];
    for (let j = i + 1; j < count; j++) {
      const b = patches[j];
      const d = [b.at[0] - a.at[0], b.at[1] - a.at[1], b.at[2] - a.at[2]];
      const d2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
      const ca = d[0] * a.normal[0] + d[1] * a.normal[1] + d[2] * a.normal[2];
      const cb = -(d[0] * b.normal[0] + d[1] * b.normal[1] + d[2] * b.normal[2]);
      if (ca <= 1e-6 || cb <= 1e-6 || blocked(a.at, b.at)) continue;
      const g = (ca * cb) / d2 / Math.PI;
      view[i * count + j] = ((g * b.area) / (d2 + b.area / Math.PI)) * gate(b.kind, a.at, b.at);
      view[j * count + i] = ((g * a.area) / (d2 + a.area / Math.PI)) * gate(a.kind, b.at, a.at);
    }
    // The room is closed. Any shortfall is error in the point estimates.
    let sum = 0;
    for (let j = 0; j < count; j++) sum += view[i * count + j];
    if (sum > 0) for (let j = 0; j < count; j++) view[i * count + j] /= sum;
  }

  const { nx, ny, nz } = grid;
  const cells = nx * ny * nz;
  const valid = new Uint8Array(cells);
  const seen = new Float32Array(cells * count * 3);
  const total = new Float32Array(cells * 6);
  for (let c = 0; c < cells; c++) {
    if (c % 32 === 0) yield;
    const cell = [c % nx, Math.floor(c / nx) % ny, Math.floor(c / nx / ny)];
    const at = cell.map(
      (n, k) => bounds.min[k] + ((n + 0.5) / [nx, ny, nz][k]) * (bounds.max[k] - bounds.min[k]),
    ) as unknown as V3;
    if (inside(at)) continue;
    valid[c] = 1;
    for (let j = 0; j < count; j++) {
      const b = patches[j];
      const d = [b.at[0] - at[0], b.at[1] - at[1], b.at[2] - at[2]];
      const d2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
      const cb = -(d[0] * b.normal[0] + d[1] * b.normal[1] + d[2] * b.normal[2]);
      if (cb <= 1e-6 || blocked(at, b.at)) continue;
      const g = ((cb / d2) * b.area * gate(b.kind, at, b.at)) / (d2 * Math.PI + b.area);
      for (let k = 0; k < 3; k++) {
        const w = g * d[k];
        seen[(c * count + j) * 3 + k] = w;
        total[c * 6 + k * 2 + (w < 0 ? 1 : 0)] += Math.abs(w);
      }
    }
  }

  const emitted = new Float32Array(count * 3),
    landing = new Float32Array(count * 3),
    sent = new Float32Array(count * 3),
    next = new Float32Array(count * 3);
  // Six faces per cell in the order +x, −x, +y, −y, +z, −z.
  const cube = new Float32Array(cells * 6 * 3);

  function illuminate({ beam, sky, ground, passage, lamps }: Sources) {
    emitted.fill(0);
    landing.fill(0);
    const [bx, by, bz] = beam.towards;
    const lit = bx > 0.02 && beam.colour.some((c) => c > 0);
    const open = clearance(by / Math.max(0.02, bx));
    // Branches beyond the glass stop about a fifth of the beam.
    const through = open * 0.8;
    // Slats catch the rest and hand part of it back as a soft glow.
    const caught = (1 - open) * bx * 0.8;
    for (let i = 0; i < count; i++) {
      const p = patches[i];
      const q = i * 3;
      if (p.kind === 'sky' || p.kind === 'ground') {
        const level = p.kind === 'sky' ? sky : ground;
        for (let k = 0; k < 3; k++) emitted[q + k] = Math.PI * level[k];
        continue;
      }
      if (p.kind === 'passage') for (let k = 0; k < 3; k++) emitted[q + k] = passage[k];
      if (p.kind === 'blinds') {
        for (let k = 0; k < 3; k++)
          landing[q + k] = caught * beam.colour[k] + 0.5 * Math.PI * (0.5 * sky[k] + 0.5 * ground[k]);
      } else if (lit) {
        const cos = p.normal[0] * bx + p.normal[1] * by + p.normal[2] * bz;
        if (cos > 0) {
          let share = 0;
          for (let a = -1; a <= 1; a += 2 / 3)
            for (let b = -1; b <= 1; b += 2 / 3) {
              // Sweep the two axes that lie in the patch.
              const flat = p.normal.findIndex((n) => n !== 0);
              const u = (flat + 1) % 3,
                v = (flat + 2) % 3;
              const at: [number, number, number] = [...p.at];
              at[u] += a * p.size[u] * 0.75;
              at[v] += b * p.size[v] * 0.75;
              const t = (aperture.x - at[0]) / bx;
              const y = at[1] + t * by,
                z = at[2] + t * bz;
              const soft = 0.03 + t * beam.spread;
              const edge = (x: number, e: number) => Math.max(0, Math.min(1, (x - e) / soft + 0.5));
              const w =
                edge(y, aperture.y0) * edge(-y, -aperture.y1) * edge(z, aperture.z0) * edge(-z, -aperture.z1);
              if (w <= 0) continue;
              const start = at.map((x, k) => x + p.normal[k] * 0.004) as unknown as V3;
              if (!blocked(start, [aperture.x, y, z])) share += w / 16;
            }
          for (let k = 0; k < 3; k++) landing[q + k] += share * through * cos * beam.colour[k];
        }
      }
      for (const lamp of lamps) {
        const d = [lamp.at[0] - p.at[0], lamp.at[1] - p.at[1], lamp.at[2] - p.at[2]];
        const d2 = Math.max(0.02, d[0] ** 2 + d[1] ** 2 + d[2] ** 2),
          r = Math.sqrt(d2);
        const cos = (d[0] * p.normal[0] + d[1] * p.normal[1] + d[2] * p.normal[2]) / r;
        if (cos <= 0 || r > lamp.reach) continue;
        let level = (cos / d2) * Math.max(0, 1 - (r / lamp.reach) ** 4) ** 2;
        if (lamp.aim && lamp.cos) {
          const c = -(d[0] * lamp.aim[0] + d[1] * lamp.aim[1] + d[2] * lamp.aim[2]) / r;
          const s = Math.max(0, Math.min(1, (c - lamp.cos[0]) / (lamp.cos[1] - lamp.cos[0])));
          level *= s * s * (3 - 2 * s);
        }
        if (level < 1e-5 || blocked(p.at.map((x, k) => x + p.normal[k] * 0.004) as unknown as V3, lamp.at))
          continue;
        for (let k = 0; k < 3; k++) landing[q + k] += level * lamp.colour[k];
      }
    }
    for (let i = 0; i < count; i++)
      for (let k = 0; k < 3; k++) sent[i * 3 + k] = emitted[i * 3 + k] + patches[i].tint[k] * landing[i * 3 + k];
  }

  // Each pass adds one more reflection. With these finishes about half of the
  // light survives each time, so the tail after six is below two percent.
  function exchange(passes: number) {
    for (let pass = 0; pass < passes; pass++) {
      for (let i = 0; i < count; i++) {
        let r = 0,
          g = 0,
          b = 0;
        const { kind, tint } = patches[i];
        if (kind !== 'sky' && kind !== 'ground') {
          const row = i * count;
          for (let j = 0, q = 0; j < count; j++, q += 3) {
            const f = view[row + j];
            r += f * sent[q];
            g += f * sent[q + 1];
            b += f * sent[q + 2];
          }
        }
        const q = i * 3;
        next[q] = emitted[q] + tint[0] * (landing[q] + r);
        next[q + 1] = emitted[q + 1] + tint[1] * (landing[q + 1] + g);
        next[q + 2] = emitted[q + 2] + tint[2] * (landing[q + 2] + b);
      }
      sent.set(next);
    }
  }

  function gather() {
    cube.fill(0);
    for (let c = 0; c < cells; c++) {
      if (!valid[c]) continue;
      const out = c * 18;
      let w = c * count * 3;
      for (let j = 0, q = 0; j < count; j++, q += 3)
        for (let k = 0; k < 3; k++, w++) {
          const f = seen[w];
          if (f === 0) continue;
          const face = out + (k * 2 + (f < 0 ? 1 : 0)) * 3;
          const m = f < 0 ? -f : f;
          cube[face] += m * sent[q];
          cube[face + 1] += m * sent[q + 1];
          cube[face + 2] += m * sent[q + 2];
        }
      for (let f = 0; f < 6; f++) {
        const n = total[c * 6 + f];
        if (n > 0) for (let k = 0; k < 3; k++) cube[out + f * 3 + k] /= n;
      }
    }
    // Cells inside the counter borrow from their neighbours, so interpolation
    // next to its faces never reaches into the dark.
    for (let c = 0; c < cells; c++) {
      if (valid[c]) continue;
      const x = c % nx,
        y = Math.floor(c / nx) % ny,
        z = Math.floor(c / nx / ny);
      let weight = 0;
      for (let dz = -2; dz <= 2; dz++)
        for (let dx = -2; dx <= 2; dx++) {
          const u = x + dx,
            v = z + dz;
          if (u < 0 || v < 0 || u >= nx || v >= nz) continue;
          const o = u + nx * (y + ny * v);
          if (!valid[o]) continue;
          const w = 1 / (dx * dx + dz * dz);
          weight += w;
          for (let k = 0; k < 18; k++) cube[c * 18 + k] += cube[o * 18 + k] * w;
        }
      if (weight) for (let k = 0; k < 18; k++) cube[c * 18 + k] /= weight;
    }
    return cube;
  }

  return {
    patches,
    view,
    cells,
    solve(sources: Sources, passes = 6) {
      illuminate(sources);
      exchange(passes);
      return gather();
    },
    radiosity: () => sent,
    landing: () => landing,
  };
}
export type Solver = ReturnType<typeof bounceSolver>;
