import * as T from 'three/webgpu';
import {
  clamp,
  cos,
  cross,
  dFdx,
  dFdy,
  float,
  fract,
  max,
  positionWorld,
  screenCoordinate,
  sin,
  texture,
  uniform,
  vec2,
} from 'three/tsl';

// This is a directional-light variant of percentage-closer soft shadows.
// Compare at several depths along the ray instead of reading raw depths from
// a comparison sampler, so the same shader works on WebGPU and WebGL 2.
// Measure distances relative to the slat plane, including exterior blockers.
export function daylightShadow(light: T.DirectionalLight) {
  const shadow = light.shadow;
  light.castShadow = true;
  const span = new T.Vector2(10.4, 7.8);
  shadow.mapSize.set(4096, 3072);
  Object.assign(shadow.camera, {
    left: -span.x / 2,
    right: span.x / 2,
    top: span.y / 2,
    bottom: -span.y / 2,
    near: 1,
    far: 17,
  });
  shadow.camera.updateProjectionMatrix();
  shadow.bias = -0.000075;
  shadow.normalBias = 0.0029;
  const inverseIncidence = uniform(1);
  const angularRadius = uniform(0.00465);
  const scale = vec2(1 / span.x, 1 / span.y);
  const depthScale = 1 / (shadow.camera.far - shadow.camera.near);
  shadow.filterNode = ({ depthTexture, shadowCoord: c }) => {
    // Change the comparison depth across the filter footprint, especially
    // on the grazing-angle countertop. Clamp at silhouettes and thin slats.
    const n = cross(dFdx(c), dFdy(c));
    const grad = clamp(n.xy.mul(n.z.negate()).div(max(n.z.mul(n.z), 1e-22)), -10, 10);
    const travel = clamp(float(2.55).sub(positionWorld.x).mul(inverseIncidence), 0.025, 6.6);
    const bound = travel.mul(angularRadius);
    const uvRadius = scale.mul(bound);
    const probes = [
      [0.48, 0.17],
      [-0.17, 0.48],
      [-0.48, -0.17],
      [0.17, -0.48],
    ];
    let hits: T.Node<'float'> = float(0.001),
      weight: T.Node<'float'> = float(0.001);
    for (const [x, y] of probes) {
      const offset = vec2(x, y).mul(uvRadius);
      const uv = c.xy.add(offset);
      const z = c.z.add(grad.dot(offset));
      const blocked = (fraction: number) =>
        float(
          texture<'float'>(depthTexture, uv).compare(z.sub(travel.mul(depthScale * fraction))),
        ).oneMinus();
      const any = blocked(0);
      hits = hits.add(any);
      weight = weight
        .add(any.mul(0.06))
        .add(blocked(0.16).mul(0.33))
        .add(blocked(0.62).mul(0.61))
        .add(blocked(1.3).mul(0.82));
    }
    const width = max(0.00145, bound.mul(clamp(weight.div(hits), 0.06, 1.82)));
    // Stable per-pixel disk rotation disperses bands on parallel slat edges.
    const angle = fract(fract(screenCoordinate.xy.dot(vec2(0.06711056, 0.00583715))).mul(52.982)).mul(
      2 * Math.PI,
    );
    const cs = cos(angle),
      sn = sin(angle);
    let sum: T.Node<'float'> = float(0);
    const taps = 24;
    for (let i = 0; i < taps; i++) {
      const r = Math.sqrt((i + 0.5) / taps),
        x = r * Math.cos(i * 2.39996323),
        y = r * Math.sin(i * 2.39996323);
      const offset = vec2(cs.mul(x).sub(sn.mul(y)), sn.mul(x).add(cs.mul(y)))
        .mul(width)
        .mul(scale);
      sum = sum.add(
        float(texture<'float'>(depthTexture, c.xy.add(offset)).compare(c.z.add(grad.dot(offset)))),
      );
    }
    return sum.div(taps);
  };
  return (direction: T.Vector3, radius: number) => {
    inverseIncidence.value = 1 / Math.max(0.05, direction.x);
    angularRadius.value = radius;
    light.target.position.set(0, 1.32, -1.48);
    light.position.copy(light.target.position).addScaledVector(direction, 9);
  };
}
