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
    // Stable per-pixel disk rotation disperses bands on parallel slat edges.
    const angle = fract(fract(screenCoordinate.xy.dot(vec2(0.06711056, 0.00583715))).mul(52.982)).mul(
      2 * Math.PI,
    );
    const cs = cos(angle),
      sn = sin(angle);
    const turned = (x: number, y: number) => vec2(cs.mul(x).sub(sn.mul(y)), sn.mul(x).add(cs.mul(y)));
    // Turn the blocker search too. Where a leaf and a branch overlap, a fixed
    // pattern switches between their two filter widths along a visible line.
    const spiral = (count: number, from: number, to: number) =>
      Array.from({ length: count }, (_, i) => {
        const r = Math.sqrt(from * from + ((to * to - from * from) * (i + 0.5)) / count);
        return [r * Math.cos(i * 2.39996323), r * Math.sin(i * 2.39996323)];
      });
    const probes = spiral(6, 0, 0.62);
    let hits: T.Node<'float'> = float(0.001),
      weight: T.Node<'float'> = float(0.001);
    for (const [x, y] of probes) {
      const offset = turned(x, y).mul(uvRadius);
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
    // Branches outside the glass blur over almost twice the radius of a slat.
    // Look for them as far out as they can reach. Stopping short leaves a hard
    // bright sliver where a branch drops out of the search.
    for (const [x, y] of spiral(8, 0.62, 1.9)) {
      const offset = turned(x, y).mul(uvRadius);
      const z = c.z.add(grad.dot(offset)).sub(travel.mul(depthScale * 1.3));
      const beyond = float(texture<'float'>(depthTexture, c.xy.add(offset)).compare(z)).oneMinus();
      hits = hits.add(beyond.mul(0.5));
      weight = weight.add(beyond.mul(0.5 * 1.82));
    }
    const width = max(0.00145, bound.mul(clamp(weight.div(hits), 0.06, 1.82)));
    let sum: T.Node<'float'> = float(0);
    const taps = 24;
    for (let i = 0; i < taps; i++) {
      const r = Math.sqrt((i + 0.5) / taps),
        x = r * Math.cos(i * 2.39996323),
        y = r * Math.sin(i * 2.39996323);
      const offset = turned(x, y).mul(width).mul(scale);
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
