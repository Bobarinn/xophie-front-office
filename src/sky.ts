import { layers } from './camera';
import * as T from 'three/webgpu';
import {
  cameraPosition,
  float,
  mix,
  positionWorld,
  reflector,
  screenUV,
  screenSize,
  smoothstep,
  texture,
  uniform,
  vec2,
  vec3,
} from 'three/tsl';
import { sky } from 'three/addons/objects/SkyMesh.js';
import { smooth, type Sun } from './sun';
import type { Tier } from './quality';

// The view beyond the glazing, by direction. Red is a distant ridge, green the
// cover of the nearer trees and lawn, blue the stars, alpha the light on leaves.
function* horizon() {
  const w = 1024,
    h = 512;
  const data = new Uint8Array(w * h * 4);
  let state = 81;
  const rand = () => (state = (1664525 * state + 1013904223) >>> 0) / 4294967296;
  const wave = (x: number, seed: number) =>
    Math.sin(x * 0.0121 + seed) + 0.55 * Math.sin(x * 0.0313 + 2.1 * seed) + 0.3 * Math.sin(x * 0.083 + 5 * seed);
  const cover = new Float32Array(w * h),
    tone = new Float32Array(w * h);
  for (let x = 0; x < w; x++) {
    if (x % 64 === 0) yield;
    const ridge = 262 + 7 * wave(x, 1.7) + 3 * Math.sin(x * 0.21) + 2 * Math.sin(x * 0.47);
    // A lawn falls away from the building toward a clipped hedge.
    const hedge = 176 + 3 * wave(x, 4.1);
    for (let y = 0; y < h; y++) {
      const i = x + y * w;
      data[4 * i] = 255 * (1 - smooth(y, ridge - 5, ridge + 5));
      if (y > hedge) continue;
      cover[i] = 1 - smooth(y, hedge - 2, hedge);
      const lawn = 0.62 + 0.05 * Math.sin(y * 0.33 + wave(x, 3)) + 0.05 * (rand() - 0.5);
      tone[i] = T.MathUtils.lerp(lawn, 0.27, smooth(y, hedge - 28, hedge - 22));
    }
  }
  // Leaves gather in clumps. Each is lit from above and shades the one below,
  // and the sky shows between them near the outline of a crown.
  function clump(cx: number, cy: number, r: number, level: number) {
    const wobble = rand() * 6.28;
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(h - 1, cy + r); y++)
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(w - 1, cx + r); x++) {
        const dx = (x - cx) / r,
          dy = (y - cy) / r;
        const angle = Math.atan2(dy, dx);
        const edge = 0.84 + 0.1 * Math.sin(5 * angle + wobble) + 0.07 * Math.sin(11 * angle - wobble);
        const k = 1 - smooth(Math.hypot(dx, dy), edge - 0.22, edge + 0.04);
        if (k <= 0) continue;
        const i = x + y * w;
        const light = level * (0.72 + 0.42 * dy - 0.16 * dx + 0.2 * (rand() - 0.5));
        cover[i] = Math.max(cover[i], k);
        tone[i] += (light - tone[i]) * k;
      }
  }
  // A second row stands behind, low and in shade. It closes the gaps beneath
  // the crowns, where the sky would otherwise show as a pale band.
  for (let x = 0; x < w; x++)
    for (let y = 170; y < 212 + 6 * wave(x, 2.6); y++) (cover[x + y * w] = 1), (tone[x + y * w] = 0.24);
  for (let j = 0; j < 620; j++) {
    if (j % 150 === 0) yield;
    const x = rand() * w,
      rise = Math.pow(rand(), 0.8);
    clump(x, 172 + rise * (58 + 9 * wave(x, 2.6)), 5 + 7 * rand(), 0.27 + 0.16 * rise + 0.09 * rand());
  }
  // The hedge is clipped, so its leaves are small and its top catches the light.
  for (let j = 0; j < 1500; j++) {
    if (j % 500 === 0) yield;
    const x = rand() * w,
      rise = rand();
    clump(x, 151 + rise * 24 + 3 * wave(x, 4.1), 2.5 + 3 * rand(), 0.24 + 0.2 * rise + 0.08 * rand());
  }
  const trees = Array.from({ length: 17 }, (_, i) => ({
    x: 175 + i * 55 + 30 * (rand() - 0.5),
    top: 268 + 52 * rand() + 22 * Math.cos(i * 0.93),
    width: 34 + 25 * rand(),
    depth: rand(),
  })).sort((a, b) => a.depth - b.depth);
  for (const tree of trees) {
    yield;
    const foot = 168,
      tall = tree.top - foot;
    for (let y = foot - 4; y < foot + tall * 0.6; y++)
      for (let x = -2; x <= 2; x++) {
        const i = Math.round(tree.x + x + 3 * Math.sin(y * 0.03 + tree.depth * 9)) + y * w;
        if (i % w > 0) (cover[i] = 1), (tone[i] = 0.17);
      }
    for (let j = 0; j < 130; j++) {
      const a = rand() * 6.28,
        q = Math.sqrt(rand());
      const lift = j / 130;
      clump(
        tree.x + tree.width * q * Math.cos(a),
        foot + tall * (0.6 + 0.37 * q * Math.sin(a)),
        3 + 7.5 * rand() * (1.25 - 0.7 * q),
        (0.4 + 0.34 * lift + 0.2 * tree.depth) * (0.8 + 0.4 * rand()),
      );
    }
  }
  yield;
  for (let i = 0; i < w * h; i++) {
    data[4 * i + 1] = 255 * cover[i];
    data[4 * i + 3] = 255 * Math.max(0, Math.min(1, tone[i]));
  }
  for (let j = 0; j < 275; j++) {
    const cx = 2 + rand() * (w - 4),
      cy = h * (0.49 + rand() * 0.5);
    const amp = 255 * Math.pow(rand(), 2);
    for (let x = Math.floor(cx) - 1; x <= cx + 1; x++)
      for (let y = Math.floor(cy) - 1; y <= cy + 1; y++) {
        data[4 * (x + y * w) + 2] = amp * Math.exp(-2.7 * ((x - cx) ** 2 + (y - cy) ** 2));
      }
  }
  const t = new T.DataTexture(data, w, h);
  t.minFilter = t.magFilter = T.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// Windows across the green: centre, half width, half height and brightness.
const houseLights = [
  [0.336, 0.408, 0.0075, 0.0105, 1],
  [0.362, 0.408, 0.0075, 0.0105, 0.55],
  [0.452, 0.385, 0.0105, 0.012, 0.8],
];

export function* windowSky(scene: T.Scene, { mirror }: Tier) {
  const view = positionWorld.sub(cameraPosition).normalize();
  const atmosphere = sky(view);
  atmosphere.rayleigh.value = 1.8;
  atmosphere.mieCoefficient.value = 0.006;
  atmosphere.sunSize.value = 0.5;
  atmosphere.cloudCoverage.value = 0;
  const skyScale = uniform(1);
  const zenith = uniform(new T.Color());
  const lowSky = uniform(new T.Color());
  const hill = uniform(new T.Color());
  const starLight = uniform(0);
  const town = uniform(0);
  const uv = view.zy.div(view.x.max(0.1)).mul(vec2(0.87, 1.49)).add(vec2(1.07, 0.5));
  const veil = texture(yield* horizon(), uv);
  const air = mix(lowSky, zenith, smoothstep(-0.045, 0.27, view.y));
  const stars = vec3(0.78, 0.86, 1)
    .mul(veil.b)
    .mul(starLight)
    .mul(smoothstep(0.018, 0.13, view.y));
  const upper = atmosphere.xyz.mul(skyScale).add(air).add(stars);
  const slope = vec3(hill.r, hill.g, hill.b);
  const distant = mix(upper, slope.mul(vec3(1.02, 1.08, 1.2)), veil.r.mul(0.62));
  // Leaves facing the sky are yellower than those in shade.
  const leaf = mix(vec3(0.86, 1, 1.02), vec3(1.16, 1.12, 0.74), veil.a);
  const foliage = slope.mul(leaf).mul(veil.a.mul(1.18).add(0.1));
  // After dark the street lamp beyond the right-hand edge rakes the crowns and
  // the lawn, and a house across the green still has its lights on.
  const fromLamp = uv.sub(vec2(0.74, 0.36)).mul(vec2(2.1, 3.4)).length();
  const raked = vec3(0.5, 0.74, 0.52)
    .mul(veil.a.pow(3).mul(2.6))
    .mul(fromLamp.mul(-3.4).exp())
    .mul(veil.g);
  let rooms: T.Node<'float'> = float(0);
  for (const [x, y, w, h, level] of houseLights) {
    const q = uv.sub(vec2(x, y)).abs().sub(vec2(w, h));
    rooms = rooms.add(smoothstep(0.008, -0.009, q.x.max(q.y)).mul(level));
  }
  const homely = vec3(1, 0.55, 0.22).mul(rooms).mul(veil.g.mul(0.72).oneMinus());
  const ground = mix(distant, foliage, veil.g.mul(0.97)).add(raked.mul(0.3).add(homely.mul(0.42)).mul(town));
  const material = new T.MeshBasicNodeMaterial();
  material.colorNode = ground.mul(float(1).sub(smoothstep(0.15, 0.4, view.y.negate()).mul(0.3)));
  const glass = new T.Mesh(new T.PlaneGeometry(3.36, 2.1), material);
  glass.position.set(2.69, 1.49, 0.1);
  glass.rotation.y = -Math.PI / 2;
  scene.add(glass);

  // Reflection at the two surfaces of the window. The room is faint in
  // daylight and becomes visible when the exterior falls below its luminance.
  // Set the glazing on the visitor layer so the desk probe sees the sky once.
  const pane = reflector({ resolutionScale: 0.25 * mirror, generateMipmaps: true, bounces: false });
  pane.target.rotation.y = -Math.PI / 2;
  pane.target.position.x = 2.682;
  scene.add(pane.target);
  const level = screenSize.y.div(1200).log2().add(0.12).max(0);
  const uvReflection = screenUV.flipX();
  const nearSide = pane.sample(uvReflection).level(level).rgb;
  const backSide = pane.sample(uvReflection.add(vec2(0.0023, 0.00017))).level(level.add(0.54)).rgb;
  const reflection = new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  reflection.colorNode = mix(nearSide, backSide, 0.41).mul(vec3(0.945, 1, 0.985));
  reflection.opacityNode = view.x.clamp(0, 1).oneMinus().pow(5).mul(0.91).add(0.083);
  const inner = new T.Mesh(glass.geometry, reflection);
  inner.position.copy(glass.position);
  inner.position.x = pane.target.position.x;
  inner.rotation.copy(glass.rotation);
  inner.layers.set(layers.plane);
  scene.add(inner);
  return (s: Sun) => {
    const el = s.elevation;
    const blue = smooth(el, -26, -8),
      day = smooth(el, -5, 8);
    const horizonGlow = Math.exp(-(((el + 2) / 9.8) ** 2));
    const sunset = (1 - smooth(el, 5, 24)) * day;
    const east = 1 - smooth(s.west, -0.5, 0.5);
    atmosphere.sunPosition.value.set(s.south, s.up, s.west);
    skyScale.value = 0.011 * day + 0.009 * smooth(el, -2, 3);
    zenith.value
      .set(0x225b9c)
      .multiplyScalar(0.07 + blue * 1.3)
      .lerp(new T.Color(0x70bcff).multiplyScalar(1.45), day);
    lowSky.value
      .set(0x5586b9)
      .multiplyScalar(0.045 + blue * 1.05)
      .lerp(new T.Color(0xffb578).multiplyScalar(1.6), horizonGlow * (0.19 + 0.72 * east))
      .lerp(new T.Color(0xfff2e2).multiplyScalar(1.48), day);
    hill.value
      .set(0x536d8f)
      .multiplyScalar(0.018 + blue * 0.3)
      .lerp(new T.Color(0x93a08a).multiplyScalar(1.19), day);
    lowSky.value.lerp(new T.Color(0xffbb68).multiplyScalar(1.95), sunset * (1 - east) * 0.89);
    hill.value.lerp(new T.Color(0xaf7f47).multiplyScalar(1.85), sunset * (1 - east) * 0.52);
    zenith.value.lerp(new T.Color(0xffd69d).multiplyScalar(1.15), sunset * (1 - east) * 0.63);
    town.value = 1 - smooth(el, -19, -7);
    starLight.value = 1.5 * (1 - smooth(el, -22, -11));
  };
}
