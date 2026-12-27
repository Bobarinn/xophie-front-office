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

// Angular silhouette of two distant, irregular tree lines. The blue channel
// carries stars. All three are sampled by view direction beyond the glazing.
function horizon() {
  const w = 1024,
    h = 512;
  const data = new Uint8Array(w * h * 4);
  let state = 81;
  const rand = () => (state = (1664525 * state + 1013904223) >>> 0) / 4294967296;
  // Fractal density gives the tree lines a soft broken edge and a little
  // transmission through the canopy. Only the lower sky needs this field.
  const rows = 318;
  const density = new Float32Array(w * rows);
  for (let layer = 0; layer < 2; layer++) {
    density.fill(0);
    for (const span of [128, 64, 32, 16, 8, 4, 2]) {
      const stride = w / span + 1;
      const knots = Float32Array.from(
        { length: stride * (Math.ceil(rows / span) + 1) },
        () => rand() - 0.5,
      );
      const gain = span ** 0.58;
      for (let y = 0; y < rows; y++) {
        const row = Math.floor(y / span) * stride;
        const fy = smooth(y % span, 0, span);
        for (let x = 0; x < w; x++) {
          const i = row + Math.floor(x / span),
            fx = smooth(x % span, 0, span);
          const a = T.MathUtils.lerp(knots[i], knots[i + 1], fx);
          const b = T.MathUtils.lerp(knots[i + stride], knots[i + stride + 1], fx);
          density[x + y * w] += T.MathUtils.lerp(a, b, fy) * gain;
        }
      }
    }
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < w; x++) {
        const i = x + y * w;
        const f = density[i];
        const edge = layer === 0 ? 226 + f * 2.5 : 176 + f * 3.7 + 12 * Math.cos(x * 0.022);
        data[4 * i + layer] = 255 * (1 - smooth(y, edge - 13, edge + 13));
        if (layer === 1) data[4 * i + 3] = 255 * smooth(f + 0.028 * (210 - y), -14, 14);
      }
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

export function windowSky(scene: T.Scene) {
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
  const uv = view.zy.div(view.x.max(0.1)).mul(vec2(0.87, 1.49)).add(vec2(1.07, 0.5));
  const veil = texture(horizon(), uv);
  const air = mix(lowSky, zenith, smoothstep(-0.045, 0.27, view.y));
  const stars = vec3(0.78, 0.86, 1)
    .mul(veil.b)
    .mul(starLight)
    .mul(smoothstep(0.018, 0.13, view.y));
  const upper = atmosphere.xyz.mul(skyScale).add(air).add(stars);
  const distant = mix(upper, hill.mul(1.12), veil.r.mul(0.76));
  const foliage = hill.mul(veil.a.mul(0.79).add(0.15));
  const ground = mix(distant, foliage, veil.g.mul(0.96));
  const material = new T.MeshBasicNodeMaterial();
  material.colorNode = ground.mul(float(1).sub(smoothstep(0.15, 0.4, view.y.negate()).mul(0.42)));
  const glass = new T.Mesh(new T.PlaneGeometry(3.36, 2.1), material);
  glass.position.set(2.69, 1.49, 0.1);
  glass.rotation.y = -Math.PI / 2;
  scene.add(glass);

  // Reflection at the two surfaces of the window. The room is faint in
  // daylight and becomes visible when the exterior falls below its luminance.
  // Set the glazing on the visitor layer so the desk probe sees the sky once.
  const pane = reflector({ resolutionScale: 0.32, generateMipmaps: true, bounces: false });
  pane.target.rotation.y = -Math.PI / 2;
  pane.target.position.x = 2.682;
  scene.add(pane.target);
  const level = screenSize.y.div(1200).log2().add(0.48).max(0);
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
      .multiplyScalar(0.205 + blue * 1.79)
      .lerp(new T.Color(0x70bcff).multiplyScalar(1.45), day);
    lowSky.value
      .set(0x5586b9)
      .multiplyScalar(0.09 + blue * 1.38)
      .lerp(new T.Color(0xffb578).multiplyScalar(1.6), horizonGlow * (0.19 + 0.72 * east))
      .lerp(new T.Color(0xfff2e2).multiplyScalar(1.48), day);
    hill.value
      .set(0x536d8f)
      .multiplyScalar(0.04 + blue * 0.48)
      .lerp(new T.Color(0x93a08a).multiplyScalar(1.19), day);
    lowSky.value.lerp(new T.Color(0xffbb68).multiplyScalar(1.95), sunset * (1 - east) * 0.89);
    hill.value.lerp(new T.Color(0xaf7f47).multiplyScalar(1.85), sunset * (1 - east) * 0.52);
    zenith.value.lerp(new T.Color(0xffd69d).multiplyScalar(1.15), sunset * (1 - east) * 0.63);
    starLight.value = 2.65 * (1 - smooth(el, -22, -11));
  };
}
