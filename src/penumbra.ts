import * as T from 'three/webgpu';
import {
  Fn,
  If,
  clamp,
  cos,
  cross,
  dFdx,
  dFdy,
  float,
  fract,
  max,
  normalWorldGeometry,
  positionWorld,
  screenCoordinate,
  sin,
  texture,
  uniform,
  vec2,
} from 'three/tsl';
import { layers } from './camera';
import type { Tier } from './quality';

// Points at even density on a ring or disk, in golden-angle order.
const spiral = (count: number, from: number, to: number) =>
  Array.from({ length: count }, (_, i) => {
    const r = Math.sqrt(from * from + ((to * to - from * from) * (i + 0.5)) / count);
    return [r * Math.cos(i * 2.39996323), r * Math.sin(i * 2.39996323)] as const;
  });
export const interleaved = () =>
  fract(fract(screenCoordinate.xy.dot(vec2(0.06711056, 0.00583715))).mul(52.982)).mul(2 * Math.PI);

// This is a directional-light variant of percentage-closer soft shadows.
// Compare at several depths along the ray instead of reading raw depths from
// a comparison sampler, so the same shader works on WebGPU and WebGL 2.
// Measure distances relative to the slat plane, including exterior blockers.
export function daylightShadow(light: T.DirectionalLight, { shadow: across, soft }: Tier) {
  const shadow = light.shadow;
  light.castShadow = true;
  const span = new T.Vector2(10.4, 7.8);
  shadow.mapSize.set(across, across * 0.75);
  const texel = 4096 / across; // against the size these offsets were set for
  Object.assign(shadow.camera, {
    left: -span.x / 2,
    right: span.x / 2,
    top: span.y / 2,
    bottom: -span.y / 2,
    near: 1,
    far: 17,
  });
  shadow.camera.updateProjectionMatrix();
  shadow.bias = -0.000075 * texel;
  shadow.normalBias = 0.0029 * texel;
  const inverseIncidence = uniform(1);
  const angularRadius = uniform(0.00465);
  const scale = vec2(1 / span.x, 1 / span.y);
  const depthScale = 1 / (shadow.camera.far - shadow.camera.near);
  const towards = uniform(new T.Vector3(1, 0, 0));
  // Mirrored views and the desk probe are blurred again, so they take a few
  // samples at the expected width and skip the search for the blocker.
  const visitor = uniform(1).onRenderUpdate(({ camera }) =>
    camera?.layers.isEnabled(layers.plane) ? 1 : 0,
  );
  shadow.filterNode = Fn(
    (inputs: unknown, builder: unknown) => {
      const { depthTexture, shadowCoord: c } = inputs as {
        depthTexture: T.DepthTexture;
        shadowCoord: T.Node<'vec3'>;
      };
      const { material } = builder as { material: T.Material };
      const lit = float(0).toVar();
      // Change the comparison depth across the filter footprint, especially
      // on the grazing-angle countertop. Clamp at silhouettes and thin slats.
      // Derivatives have to be taken before the first branch.
      const n = cross(dFdx(c), dFdy(c));
      const translucent = material.name === 'Strelitzia blades';
      const incidence = normalWorldGeometry.dot(towards).toVar();
      // At sunrise the light skims the seats at two degrees. Depth then climbs
      // steeply across the map, so the limit has to open up with the angle.
      const steepest = clamp(float(0.9).div(max(incidence, 0.02)), 10, 30);
      const grad = clamp(n.xy.mul(n.z.negate()).div(max(n.z.mul(n.z), 1e-22)), steepest.negate(), steepest).toVar();
      const rotation = interleaved().toVar();
      const compare = (uv: T.Node<'vec2'>, z: T.Node<'float'>) =>
        float(texture<'float'>(depthTexture, uv).compare(z));
      const travel = clamp(float(2.55).sub(positionWorld.x).mul(inverseIncidence), 0.025, 6.6).toVar();
      const bound = travel.mul(angularRadius).toVar();

      // Sunlight reaches the room only through the glass. Follow the ray back
      // to the window and leave at once if it meets a wall. That settles most
      // of the picture. Leaves transmit light, so their far side still counts.
      const exit = positionWorld.yz.add(towards.yz.mul(float(2.5).sub(positionWorld.x).mul(inverseIncidence)));
      const margin = bound.add(0.03);
      const within = (x: T.Node<'float'>, a: number, b: number) =>
        x.greaterThan(margin.negate().add(a)).and(x.lessThan(margin.add(b)));
      const facing = translucent ? float(1) : incidence;
      const reachable = positionWorld.x
        .greaterThan(2.42)
        .or(within(exit.x, 0.45, 2.55).and(within(exit.y, -1.58, 1.78)));
      If(reachable.and(facing.greaterThan(0)), () => {
        const uvRadius = scale.mul(bound).toVar();
        // Stable per-pixel disk rotation disperses bands on parallel slat edges.
        const cs = cos(rotation).toVar(),
          sn = sin(rotation).toVar();
        const turned = (x: number, y: number) =>
          vec2(cs.mul(x).sub(sn.mul(y)), sn.mul(x).add(cs.mul(y)));
        const spread = (taps: number, width: T.Node<'float'>) => {
          let sum: T.Node<'float'> = float(0);
          for (const [x, y] of spiral(taps, 0, 1)) {
            const offset = turned(x, y).mul(width).mul(scale);
            sum = sum.add(compare(c.xy.add(offset), c.z.add(grad.dot(offset))));
          }
          return sum.div(taps);
        };
        If(visitor.lessThan(0.5), () => {
          lit.assign(spread(4, max(0.002, bound.mul(0.7))));
        }).Else(() => {
          const hits = float(0.001).toVar(),
            weight = float(0.001).toVar(),
            core = float(0).toVar();
          // Turn the blocker search too. Where a leaf and a branch overlap, a
          // fixed pattern switches between their filter widths along a line.
          for (const [x, y] of spiral(5, 0, 0.62)) {
            const offset = turned(x, y).mul(uvRadius);
            const uv = c.xy.add(offset);
            const z = c.z.add(grad.dot(offset));
            const blocked = (fraction: number) =>
              compare(uv, z.sub(travel.mul(depthScale * fraction))).oneMinus();
            const any = blocked(0);
            hits.addAssign(any);
            core.addAssign(any);
            weight.addAssign(
              any.mul(0.06).add(blocked(0.16).mul(0.33)).add(blocked(0.7).mul(0.72)).add(blocked(1.3).mul(0.71)),
            );
          }
          // Branches outside the glass blur over almost twice the radius of a
          // slat. Look for them as far out as they can reach. Stopping short
          // leaves a hard sliver where a branch drops out of the search.
          for (const [x, y] of spiral(6, 0.62, 1.9)) {
            const offset = turned(x, y).mul(uvRadius);
            const z = c.z.add(grad.dot(offset)).sub(travel.mul(depthScale * 1.3));
            const beyond = compare(c.xy.add(offset), z).oneMinus();
            hits.addAssign(beyond.mul(0.5));
            weight.addAssign(beyond.mul(0.5 * 1.82));
          }
          // Open sun needs no filter. That is about half of the lit pixels.
          // Neither does the middle of a shadow wider than its own soft edge.
          const reach = clamp(weight.div(hits), 0.06, 1.82).toVar();
          If(hits.lessThan(0.01), () => {
            lit.assign(1);
          }).ElseIf(core.lessThan(4.5).or(reach.greaterThan(0.6)), () => {
            // A texel is 2.5 mm across the ray but many times that along a
            // surface the light only skims. Widen the filter to hide the steps.
            const finest = clamp(float(0.0004 * texel).div(max(incidence, 0.02)), 0.00145 * texel, 0.0085 * texel);
            lit.assign(spread(soft, max(finest, bound.mul(reach))));
          });
        });
      });
      return lit;
    },
  ) as unknown as typeof shadow.filterNode;
  return (direction: T.Vector3, radius: number) => {
    inverseIncidence.value = 1 / Math.max(0.05, direction.x);
    towards.value.copy(direction);
    angularRadius.value = radius;
    light.target.position.set(0, 1.32, -1.48);
    light.position.copy(light.target.position).addScaledVector(direction, 9);
  };
}
