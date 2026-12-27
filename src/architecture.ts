import * as T from 'three/webgpu';
import { Parts } from './furnishings/craft';
import { telephone } from './furnishings/phone';
import { waitingChairs } from './furnishings/chairs';
import { birdOfParadise } from './furnishings/plant';
import { finishes, coordinates, type Finish } from './materials';
import type { Surfaces } from './surfaces';
import type { Tier } from './quality';
import { bell, counter, curveRadius, lamp, room } from './plan';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const lampCentre = new T.Vector3(...lamp);
type G = T.BufferGeometry;
type V = [number, number, number];
const pi = Math.PI;
const axis = -0.885,
  rad = 0.54,
  spring = 1.83;
const near = (x: number, size: number) => Math.exp(-Math.abs(x) / size);
const clamp = T.MathUtils.clamp;

// Soft contact at architectural junctions for the volume study. Evaluated on
// vertices once, independent of the solar position. No photographs or baked images.
function contact(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
  const jamb = T.MathUtils.smoothstep(
    Math.hypot(x - axis, Math.max(0, y - spring)),
    rad - 0.11,
    rad + 0.045,
  );
  const reveal = 1 - T.MathUtils.smoothstep(-z, 2.01, 2.29);
  const floor = 1 - Math.abs(ny),
    end = 1 - Math.abs(nz),
    side = 1 - Math.abs(nx);
  let a = 1;
  a *= 1 - floor * (0.29 * near(y, 0.115) + 0.28 * near(y - 2.8, 0.155));
  a *= 1 - end * jamb * reveal * (0.27 * near(z + 2, 0.19) + 0.2 * near(z + 2, 0.033));
  a *= 1 - side * (0.24 * near(x + 2.5, 0.25) + 0.22 * near(x - 2.5, 0.13));
  if (y < 0.02) {
    const d = counter;
    const slope = Math.atan2(x - d.x, z - d.z + curveRadius);
    const dx = Math.max(0, Math.abs(slope) * curveRadius - d.width / 2 + d.radius);
    const dz = Math.max(
      0,
      Math.abs(Math.hypot(x - d.x, z - d.z + curveRadius) - curveRadius) - d.depth / 2 + d.radius,
    );
    const dist = Math.max(0, Math.hypot(dx, dz) - d.radius + 0.065);
    a *= 1 - 0.62 * near(dist, 0.08) - 0.24 * near(dist, 0.37);
    if (x < -1.54) a *= 1 - 0.64 * near(z + 1.63, 0.12);
    a *= 1 - 0.42 * jamb * near(z + 2, 0.085);
    a *= 1 - 0.38 * near(Math.abs(x - axis) - rad, 0.065) * near(z + 2.13, 0.25);
    if (z < -2.27) {
      a *= 1 - 0.72 * near(z + 5.56, 0.1) - 0.16 * near(z + 5.56, 0.48);
      a *= 1 - 0.64 * near(Math.abs(x - axis) - 0.735, 0.115);
    }
  }
  const hall = T.MathUtils.smoothstep(-z, 2, 3.25);
  a *= 1 - hall * (0.19 + 0.32 * near(Math.abs(x - axis) - 0.75, 0.19) * side);
  a *= 1 - 0.52 * near(z + 5.63, 0.18) * end;
  a *= 1 - 0.44 * hall * near(y - 2.64, 0.17) * floor;
  a *= 1 - 0.28 * hall * near(y, 0.27) * floor;
  if (z < -5.5 && Math.abs(x - axis) < 0.45) a *= 1.28 - 0.18 * near(y, 0.1);
  if (z < -1.51 && nx > 0.85 && x < -1.45) a *= 1 - 0.41 * near(y, 0.14);
  if (nx > 0.8 && x < -1.5) a *= 1 - 0.28 * near(z + 2, 0.2);
  if (nz > 0.9 && z < -1.98 && z >= -2.001 && x < -1.4) a *= 1 - 0.5 * near(x + 1.53, 0.056);
  if (nz > 0.9 && z < -5.5) a *= 1 - 0.44 * near(Math.abs(x - axis) - 0.46, 0.09);
  if (z > -0.83 && z < 0.25 && y > 0.1 && y < 0.98 && Math.abs(x - counter.x) < 1.255) {
    a *= 1 - 0.41 * near(y - 0.98, 0.048) - 0.29 * near(y - 0.1, 0.085);
  }
  if (z >= -2.001) {
    if (nz > 0.8 && z < -1.98) {
      a *= 1 - 0.33 * near(y - 2.77, 0.08) - 0.13 * near(y - 2.77, 0.4);
      a *= 1 - 0.37 * near(y - 0.092, 0.06);
    }
    if (ny < -0.8) a *= 1 - 0.48 * near(z + 1.8, 0.23);
    if (ny > 0.99 && y < 0.01) a *= 1 - 0.48 * near(x - 2.5, 0.26) - 0.22 * near(x + 2.5, 0.28);
    if (x > 2.4 && z < -1.57) a *= 1 - 0.2 * near(z + 2, 0.12);
  }
  return clamp(a, 0.045, 1);
}

// Sweep a horizontal outline between height/profile pairs. Horizontal
// displacement at each ring gives the slab a real eased edge in silhouette.
function slab(w: number, d: number, h: number, r: number, bevel: number, detail = false) {
  const pos: number[] = [],
    idx: number[] = [];
  const rings = [
    [0, bevel],
    [bevel * 0.293, bevel * 0.293],
    [bevel, 0],
    [h - bevel, 0],
    [h - bevel * 0.293, bevel * 0.293],
    [h, bevel],
  ];
  const perimeter = (ring: number[]) => {
    const [y, inset] = ring;
    const line: V[] = [];
    for (let q = 0; q < 4; q++) {
      const cx = (q === 0 || q === 3 ? 1 : -1) * (w / 2 - r);
      const cz = (q < 2 ? 1 : -1) * (d / 2 - r);
      for (let j = 0; j <= 28; j++) {
        const theta = ((q + j / 28) * pi) / 2;
        line.push([cx + (r - inset) * Math.cos(theta), y - h / 2, cz + (r - inset) * Math.sin(theta)]);
      }
      const nextLength = q % 2 === 0 ? w - 2 * r : d - 2 * r;
      const steps = Math.ceil(nextLength / 0.04);
      for (let j = 1; j < steps; j++) {
        const t = 1 - (2 * j) / steps;
        if (q % 2 === 0) line.push([cx * t, y - h / 2, Math.sign(cz) * (d / 2 - inset)]);
        else line.push([Math.sign(cx) * (w / 2 - inset), y - h / 2, cz * t]);
      }
    }
    return line;
  };
  const count = perimeter(rings[0]).length;
  for (let n = 0; n < rings.length; n++) {
    for (const v of perimeter(rings[n])) pos.push(...v);
    if (n === 0) continue;
    for (let j = 0; j < count; j++) {
      const a = (n - 1) * count + j,
        b = (n - 1) * count + ((j + 1) % count);
      idx.push(a, a + count, b, b, a + count, b + count);
    }
  }
  // Subdivide the top to carry the bend and bevel around the ends of the desk.
  for (const upper of [true, false]) {
    let outer = upper ? (rings.length - 1) * count : 0;
    const outline = perimeter(rings[upper ? rings.length - 1 : 0]);
    const divisions = upper && detail ? 20 : 4;
    for (let step = 1; step < divisions; step++) {
      const s = 1 - step / divisions,
        inner = pos.length / 3;
      for (const [x, y, z] of outline) pos.push(x * s, y, z * s);
      for (let j = 0; j < count; j++) {
        const k = (j + 1) % count;
        if (upper) idx.push(outer + j, inner + j, outer + k, outer + k, inner + j, inner + k);
        else idx.push(outer + j, outer + k, inner + j, outer + k, inner + k, inner + j);
      }
      outer = inner;
    }
    const centre = pos.length / 3;
    pos.push(0, outline[0][1], 0);
    for (let j = 0; j < count; j++) {
      const a = outer + j,
        b = outer + ((j + 1) % count);
      if (upper) idx.push(a, centre, b);
      else idx.push(a, b, centre);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geometry.setIndex(idx);
  geometry.computeVertexNormals();
  return geometry;
}

// Yields between pieces, so the page can answer a visitor while it is built.
export function* architecture(scene: T.Scene, surfaces: Surfaces, tier: Tier) {
  const {
    oak,
    ash,
    stone,
    floor,
    plaster,
    ceiling,
    brass,
    globe,
    bronze,
    shadow,
    gap,
    linen,
    ivory,
    cove,
    privacy,
    brightness,
    invite,
  } = finishes(scene, surfaces, counter.height, [lampCentre.x, lampCentre.z, 0.092], [...bell, 0.052], tier);
  const batches = new Map<Finish, G[]>();

  // A common bend keeps the stone edge, shadow line and cabinet faces concentric.
  let bending = false;

  function add(g: G, m: Finish, at: V, rotation: V = [0, 0, 0], tone = 1) {
    g.rotateX(rotation[0]);
    g.rotateY(rotation[1]);
    g.rotateZ(rotation[2]);
    g.translate(...at);
    const p = g.getAttribute('position'),
      n = g.getAttribute('normal');
    if (bending) {
      for (let i = 0; i < p.count; i++) {
        const t = (p.getX(i) - counter.x) / curveRadius;
        const r = curveRadius + p.getZ(i) - counter.z;
        const sin = Math.sin(t),
          cos = Math.cos(t);
        p.setXYZ(i, counter.x + r * sin, p.getY(i), counter.z + r * cos - curveRadius);
        const nx = (n.getX(i) * curveRadius) / r,
          nz = n.getZ(i);
        n.setXYZ(i, nx * cos + nz * sin, n.getY(i), nz * cos - nx * sin);
      }
      g.normalizeNormals();
    }
    const color = new Float32Array(p.count * 3);
    const ribSides = m === oak && g instanceof T.PlaneGeometry ? g.parameters.widthSegments + 1 : 0;
    for (let i = 0; i < p.count; i++) {
      const edge = ribSides ? Math.abs((2 * (i % ribSides)) / (ribSides - 1) - 1) : 0;
      const occlusion = 1 - 0.46 * edge ** 4;
      const a =
        contact(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)) * tone * occlusion;
      const lift =
        m === plaster && p.getZ(i) >= -2.001 && p.getZ(i) < -1.999 && n.getZ(i) > 0.99
          ? 0.54 * near(p.getY(i) - 2.762, 0.126) + 0.13 * near(p.getY(i) - 2.762, 0.54)
          : 0;
      color.set([a + lift, a + lift * 0.8, a + lift * 0.56], i * 3);
    }
    g.setAttribute('color', new T.BufferAttribute(color, 3));
    coordinates(g, m);
    if (!batches.has(m)) batches.set(m, []);
    batches.get(m)!.push(g.index ? g.toNonIndexed() : g);
  }
  function box(m: Finish, size: V, at: V, r = 0, rotation: V = [0, 0, 0], tone = 1) {
    const g = r
      ? new RoundedBoxGeometry(...size, 2, r)
      : new T.BoxGeometry(
          ...size,
          Math.ceil(size[0] / 0.09),
          Math.ceil(size[1] / 0.09),
          Math.ceil(size[2] / 0.09),
        );
    add(g, m, at, rotation, tone);
  }
  function surface(m: Finish, w: number, h: number, at: V, rotate: V = [0, 0, 0], tone = 1) {
    add(new T.PlaneGeometry(w, h, Math.ceil(w / 0.045), Math.ceil(h / 0.045)), m, at, rotate, tone);
  }
  function turned(m: Finish, points: [number, number][], at: V) {
    add(
      new T.LatheGeometry(
        points.map((p) => new T.Vector2(...p)),
        64,
      ),
      m,
      at,
    );
  }
  // Shell and slab joints.
  const { width: W, depth: D, height: H } = room;
  surface(floor, W, D, [0, 0, 0], [-pi / 2, 0, 0]);
  surface(ceiling, W, D, [0, H, 0], [pi / 2, 0, 0]);
  surface(plaster, D, H, [-W / 2, H / 2, 0], [0, pi / 2, 0]);
  surface(plaster, W, H, [0, H / 2, D / 2], [0, pi, 0]);
  yield;
  for (const x of [-1.72, -0.52, 0.68, 1.88])
    box(floor, [0.002, 0.001, D], [x, 0, 0], 0, [0, 0, 0], 0.49);
  for (const z of [-1.43, -0.23, 0.97]) box(floor, [W, 0.001, 0.002], [0, 0, z], 0, [0, 0, 0], 0.49);
  // 1.08 m clear passage. The arched soffit continues into a deeper corridor.

  const round = 0.018;
  const mouth = rad + round;
  for (const [left, right] of [
    [-2.5, axis - mouth],
    [axis + mouth, 2.5],
  ]) {
    const w = right - left,
      x = (left + right) / 2;
    surface(plaster, w, H, [x, H / 2, -2]);
    box(plaster, [w, 0.085, 0.018], [x, 0.043, -1.99], 0.002, [0, 0, 0], 0.82);
    box(bronze, [w, 0.006, 0.008], [x, 0.089, -1.996]);
  }

  for (const side of [-1, 1]) {
    surface(plaster, 3.35, 2.64, [axis + side * 0.75, 1.32, -3.955], [0, (-side * pi) / 2, 0]);
    box(ash, [0.12, 2.64, 0.09], [axis + side * 0.699, 1.32, -3.32], 0.005);
    box(bronze, [0.06, 0.08, 3.35], [axis + side * 0.72, 0.04, -3.955]);
    box(plaster, [0.21, 2.65, 0.035], [axis + side * 0.645, 1.325, -2.292]);
  }
  // Continuous plaster across the arch, with an 18 mm bullnose on each jamb.
  const crown = new T.PlaneGeometry(1, 1, 96, 24);
  for (let j = 0; j <= 24; j++)
    for (let k = 0; k <= 96; k++) {
      const angle = (1 - k / 96) * pi;
      const drop = H - spring - mouth * Math.sin(angle);
      crown.attributes.position.setXYZ(
        j * 97 + k,
        axis + mouth * Math.cos(angle),
        H - (j / 24) * drop,
        -2,
      );
    }
  crown.computeVertexNormals();
  add(crown, plaster, [0, 0, 0]);
  const profile: [number, number][] = [];
  for (let j = 0; j <= 7; j++) {
    const t = (j * pi) / 14;
    profile.push([mouth - round * Math.sin(t), -2 - round * (1 - Math.cos(t))]);
  }
  for (let j = 1; j <= 9; j++) profile.push([rad, -2 - round - ((0.28 - round) * j) / 9]);
  const sides = 40,
    n = 96 + sides * 2;
  const arch = new T.PlaneGeometry(1, 1, n, profile.length - 1);
  yield;
  for (let i = 0; i < profile.length; i++) {
    const [radius, z] = profile[i];
    for (let j = 0; j <= n; j++) {
      const turn = clamp((j - sides) / 96, 0, 1) * pi;
      const rise = spring * Math.min(1, j / sides, (n - j) / sides);
      arch.attributes.position.setXYZ(
        i * (n + 1) + j,
        axis - radius * Math.cos(turn),
        rise + radius * Math.sin(turn),
        z,
      );
    }
  }
  arch.computeVertexNormals();
  add(arch, plaster, [0, 0, 0]);

  // Joinery in the staff corridor is visible through the opening.
  surface(plaster, 1.5, 2.64, [axis, 1.32, -5.63]);
  for (const side of [-1, 1]) {
    box(ash, [0.046, 2.18, 0.09], [axis + side * 0.48, 1.09, -5.56], 0.002);
    box(bronze, [0.012, 2.152, 0.071], [axis + side * 0.454, 1.076, -5.57]);
    box(ash, [0.074, 2.3, 0.065], [axis + side * 0.7, 1.15, -4.5], 0.002);
    box(ash, [0.072, 0.07, 1.25], [axis + side * 0.7, 2.329, -3.908], 0.004);
    box(ash, [0.025, 2.3, 1.126], [axis + side * 0.72, 1.15, -3.91], 0.004);
    box(bronze, [0.03, 0.19, 0.042], [axis + side * 0.695, 1.02, -4.34], 0.004);
    box(brass, [0.084, 0.02, 0.14], [axis + side * 0.666, 1.04, -4.295], 0.008);
  }
  box(ash, [1.0, 0.046, 0.09], [axis, 2.19, -5.56], 0.002);
  box(bronze, [0.921, 0.014, 0.068], [axis, 2.162, -5.565]);
  surface(floor, 1.5, 3.63, [axis, 0, -3.815], [-pi / 2, 0, 0]);
  surface(ceiling, 1.5, 3.63, [axis, 2.64, -3.815], [pi / 2, 0, 0]);
  box(bronze, [rad * 2, 0.001, 0.009], [axis, 0.0004, -2.27]);
  for (const z of [-2.63, -3.83, -5.03])
    box(floor, [1.5, 0.001, 0.002], [axis, 0, z], 0, [0, 0, 0], 0.51);
  box(floor, [0.002, 0.001, 3.63], [-0.52, 0, -3.815], 0, [0, 0, 0], 0.51);
  box(ash, [0.9, 2.15, 0.055], [axis, 1.08, -5.59], 0.002);
  box(bronze, [0.9, 0.01, 0.04], [axis, 0.006, -5.59]);
  // Narrow sidelight recessed into the end door.
  box(bronze, [0.172, 1.666, 0.009], [axis - 0.255, 1.206, -5.558], 0.002);
  box(privacy, [0.15, 1.643, 0.012], [axis - 0.255, 1.206, -5.555], 0.002);
  for (let j = 0; j < 12; j++)
    box(privacy, [0.005, 1.64, 0.004], [axis - 0.326 + j * 0.01283, 1.206, -5.548]);
  box(bronze, [0.04, 0.185, 0.012], [axis + 0.375, 1.013, -5.555], 0.004);
  box(bronze, [0.018, 0.024, 0.069], [axis + 0.375, 1.04, -5.52], 0.005);
  box(brass, [0.132, 0.022, 0.024], [axis + 0.316, 1.04, -5.483], 0.008);
  add(new T.CylinderGeometry(0.073, 0.073, 0.009, 48), bronze, [axis, 2.636, -4.55]);
  add(new T.CylinderGeometry(0.053, 0.053, 0.012, 48), ivory, [axis, 2.634, -4.55]);
  // A shallow ceiling shadow gap, recessed apertures and perimeter trim.
  box(ceiling, [W, 0.014, 0.136], [0, 2.79, -1.932], 0, [0, 0, 0], 0.46);
  // The strip sits against the panel, out of sight even from the counter.
  box(cove, [W - 0.18, 0.008, 0.024], [-0.09, 2.779, -1.88]);
  box(ceiling, [W - 0.076, 0.057, D - 0.135], [-0.038, 2.77, 0.0675], 0.002, [0, 0, 0], 0.38);
  surface(ceiling, W - 0.076, D - 0.135, [-0.038, 2.741, 0.0675], [pi / 2, 0, 0]);
  yield;
  for (const x of [-1.38, 0.16, 1.7])
    for (const z of [-1.62, 0.44]) {
      add(new T.CylinderGeometry(0.049, 0.049, 0.005, 40), shadow, [x, 2.741, z]);
      add(new T.CylinderGeometry(0.032, 0.032, 0.007, 40), brass, [x, 2.74, z]);
      add(new T.CylinderGeometry(0.022, 0.022, 0.009, 40), ivory, [x, 2.74, z]);
    }

  // South elevation. Slats have a rolled crown and a small variation in pitch.
  for (const [z, d] of [
    [-1.79, 0.42],
    [1.89, 0.22],
  ])
    box(plaster, [0.22, H, d], [2.61, H / 2, z]);
  box(plaster, [0.22, 0.42, 3.36], [2.61, 0.21, 0.1]);
  box(plaster, [0.22, 0.25, 3.36], [2.61, 2.675, 0.1]);
  box(stone, [0.29, 0.037, 3.4], [2.55, 0.437, 0.1], 0.004);
  for (const z of [-1.56, -0.45, 0.65, 1.76]) box(bronze, [0.088, 2.07, 0.045], [2.63, 1.483, z], 0.003);
  for (const y of [0.488, 2.51]) box(bronze, [0.09, 0.06, 3.36], [2.63, y, 0.1], 0.003);
  const slat = new T.Shape();
  slat.moveTo(-0.026, -0.0012);
  slat.quadraticCurveTo(0, 0.0028, 0.026, -0.0012);
  slat.lineTo(0.026, -0.0036);
  slat.quadraticCurveTo(0, 0.0004, -0.026, -0.0036);
  slat.closePath();
  const blade = new T.ExtrudeGeometry(slat, {
    depth: 1.107,
    curveSegments: 6,
    steps: 1,
    bevelEnabled: false,
  });
  blade.translate(0, 0, -0.5535);
  // One valance hides the three head rails and the gaps between them.
  box(ash, [0.079, 0.059, 3.33], [2.508, 2.48, 0.1], 0.002);
  for (const z of [-1.01, 0.1, 1.21]) {
    for (let j = 0; j < 33; j++) {
      yield;
      // The three blinds hang edge to edge and are drawn to the same angle, so
      // each slat lines up with its neighbour and only wanders a fraction.
      const tilt = -0.17 + 0.006 * Math.sin(11 * j) + 0.0022 * Math.sin(7 * z + 5 * j);
      add(blade.clone(), linen, [2.501, 2.419 - j * 0.059, z], [0, 0, tilt]);
    }
    for (const dz of [-0.41, 0.41]) {
      box(ash, [0.002, 1.956, 0.009], [2.469, 1.483, z + dz]);
      box(ash, [0.002, 1.956, 0.009], [2.532, 1.483, z + dz]);
    }
    box(linen, [0.062, 0.018, 1.106], [2.502, 0.513, z], 0.002);
  }
  blade.dispose();

  // Return the skirting around the window wall and under the projecting sill.
  box(plaster, [0.021, 0.085, 4], [2.49, 0.043, 0], 0.001, [0, 0, 0], 0.81);
  box(bronze, [0.009, 0.006, 4], [2.496, 0.089, 0]);
  box(plaster, [0.021, 0.085, 3.62], [-2.49, 0.043, 0.19], 0.001, [0, 0, 0], 0.81);
  box(bronze, [0.009, 0.006, 3.62], [-2.496, 0.089, 0.19]);
  box(ash, [0.035, 0.023, 3.38], [2.478, 0.409, 0.1], 0.002);
  // Floor-to-ceiling bank tucked into the left return of the room.
  box(shadow, [0.96, 2.769, 0.34], [-2.02, 1.385, -1.83]);
  for (let i = 0; i < 2; i++) {
    const x = -2.255 + 0.47 * i;
    box(ash, [0.466, 2.082, 0.033], [x, 1.132, -1.643], 0.002, [0, 0, 0], 0.68 + 0.065 * i);
    box(ash, [0.466, 0.572, 0.033], [x, 2.464, -1.643], 0.002, [0, 0, 0], 0.68 + 0.065 * i);
  }
  box(ash, [0.017, 2.75, 0.37], [-1.531, 1.375, -1.815], 0.002);
  box(bronze, [0.015, 0.29, 0.033], [-2.054, 1.01, -1.61], 0.004);

  // A seated-height writing surface is stepped down on the staff side of the counter.
  const c = counter;
  box(ash, [1.54, 0.045, 0.43], [c.x, 0.72, -0.748], 0.005);
  for (const side of [-1, 1]) box(ash, [0.035, 0.7, 0.43], [c.x + side * 0.75, 0.35, -0.748], 0.002);
  bending = true;
  add(slab(c.width - 0.056, c.depth - 0.056, 0.016, c.radius - 0.028, 0.002), gap, [
    c.x,
    c.height - 0.059,
    c.z,
  ]);
  add(slab(c.width, c.depth, 0.05, c.radius, 0.005, true), stone, [c.x, c.height - 0.025, c.z]);
  add(slab(c.width - 0.143, c.depth - 0.143, 0.115, c.radius - 0.0715, 0.002), bronze, [
    c.x,
    0.0575,
    c.z,
  ]);
  // Tambour geometry follows the radius of the counter, including both returns.
  const radius = c.radius - 0.046,
    half = c.width / 2 - c.radius;
  const run = 2 * half + pi * radius,
    ribs = 85;
  box(ash, [half * 2, 0.875, 0.555], [c.x, 0.54, c.z]);
  for (const side of [-1, 1])
    add(new T.CylinderGeometry(radius - 0.013, radius - 0.013, 0.875, 64), ash, [
      c.x + side * half,
      0.54,
      c.z,
    ]);
  for (let i = 0; i < ribs; i++) {
    yield;
    const t = run * ((i + 0.5) / ribs - 0.5);
    const turn = (Math.sign(t) * Math.max(0, Math.abs(t) - half)) / radius;
    const x = c.x + clamp(t, -half, half) + radius * Math.sin(turn);
    const z = c.z + radius * Math.cos(turn);
    // Map a rounded cross section along each board, sampling near both edges
    // so the shadow beneath the stone dies out across the front.
    const w = run / ribs / 2 - 0.0009;
    const profile = [
      [-w, -0.01],
      [-w, 0.007],
      [-w + 0.001, 0.0105],
      [-w + 0.003, 0.012],
      [-w + 0.006, 0.013],
      [w - 0.006, 0.013],
      [w - 0.003, 0.012],
      [w - 0.001, 0.0105],
      [w, 0.007],
      [w, -0.01],
    ];

    const levels = [0.11, 0.135, 0.19, 0.28, 0.5, 0.72, 0.855, 0.913, 0.97];
    const fluted = new T.PlaneGeometry(1, 1, profile.length - 1, levels.length - 1);
    const p = fluted.getAttribute('position');
    for (let j = 0; j < levels.length; j++)
      for (let k = 0; k < profile.length; k++) {
        p.setXYZ(j * profile.length + k, profile[k][0], levels[levels.length - 1 - j], profile[k][1]);
      }
    fluted.computeVertexNormals();
    const uv = fluted.getAttribute('uv');
    let length = 0;
    for (let k = 0; k < profile.length; k++) {
      if (k > 0)
        length += Math.hypot(profile[k][0] - profile[k - 1][0], profile[k][1] - profile[k - 1][1]);
      for (let j = 0; j < levels.length; j++) {
        const index = j * profile.length + k;
        const v = p.getY(index) / 2.2;
        uv.setXY(
          index,
          length / 0.84 + ((i * 0.61803399) % 1),
          i % 2 ? 0.93 - v : v + 0.34 * (0.5 + 0.5 * Math.sin(i * 132.9)),
        );
      }
    }
    add(
      fluted,
      oak,
      [x, 0, z],
      [0, turn, 0],
      0.94 + 0.059 * Math.sin(i * 76) + 0.035 * Math.cos(i * 31.21),
    );
  }

  bending = false;
  // Use short tangent transitions at turned edges. Without these the
  // interpolated normals bend reflections up the length of the stem.
  const [lx, , lz] = lampCentre.toArray();
  turned(
    brass,
    [
      [0, 0],
      [0.0935, 0],
      [0.094, 0.0005],
      [0.094, 0.0015],
      [0.094, 0.012],
      [0.0935, 0.0135],
      [0.092, 0.0148],
      [0.089, 0.0155],
      [0.086, 0.0157],
      [0.03, 0.017],
      [0.026, 0.017],
      [0.024, 0.0177],
      [0.023, 0.019],
      [0.023, 0.023],
      [0.021, 0.024],
      [0.021, 0.027],
      [0.021, 0.153],
      [0.021, 0.155],
      [0.022, 0.158],
      [0.024, 0.16],
      [0.046, 0.166],
      [0.05, 0.1675],
      [0.051, 0.169],
      [0.051, 0.175],
      [0.0505, 0.177],
      [0.049, 0.178],
      [0.045, 0.178],
      [0, 0.178],
    ],
    [lx, c.height, lz],
  );
  add(new T.SphereGeometry(0.112, 96, 64), globe, lampCentre.toArray());
  turned(
    shadow,
    [
      [0, 0],
      [0.053, 0],
      [0.053, 0.008],
      [0.05, 0.014],
      [0, 0.014],
    ],
    [bell[0], c.height, bell[1]],
  );
  turned(
    brass,
    [
      [0, 0.014],
      [0.043, 0.014],
      [0.045, 0.0145],
      [0.046, 0.0155],
      [0.046, 0.017],
      [0.0455, 0.018],
      [0.044, 0.0187],
      [0.0435, 0.0195],
      [0.043, 0.0205],
      [0.0423, 0.028],
      [0.041, 0.033],
      [0.039, 0.038],
      [0.036, 0.042],
      [0.032, 0.046],
      [0.027, 0.049],
      [0.021, 0.052],
      [0.015, 0.0538],
      [0.01, 0.0547],
      [0.007, 0.055],
      [0.006, 0.0555],
      [0.0058, 0.057],
      [0.0042, 0.057],
      [0.0042, 0.052],
    ],
    [bell[0], c.height, bell[1]],
  );

  function* commit() {
    let mesh!: T.Mesh;
    for (const [material, parts] of batches) {
      yield;
      mesh = new T.Mesh(mergeGeometries(parts), material);
      material.shadowSide = material === globe ? T.FrontSide : T.DoubleSide;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);
      for (const p of parts) p.dispose();
    }
    batches.clear();
    return mesh;
  }
  yield* commit();
  // The plunger slides through the crown of the bell on its own.
  turned(
    brass,
    [
      [0, 0.05],
      [0.004, 0.05],
      [0.004, 0.058],
      [0.004, 0.063],
      [0.005, 0.064],
      [0.01, 0.0655],
      [0.011, 0.0665],
      [0.011, 0.069],
      [0.01, 0.07],
      [0.009, 0.0703],
      [0, 0.0706],
    ],
    [bell[0], c.height, bell[1]],
  );
  const plunger = yield* commit();
  const furniture=new Parts();
  yield;
  telephone(furniture,c.height);
  yield;
  yield* waitingChairs(furniture,oak);
  yield* birdOfParadise(furniture,plaster);
  yield* furniture.commit(scene);
  return { brightness, ivory, linen, privacy, plunger, invite };
}
