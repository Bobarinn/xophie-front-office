import * as T from 'three/webgpu';
import { Fn, Loop, float, screenCoordinate, vec2, vec4 } from 'three/tsl';
import { generateMaterials } from './materials';
import { drained } from './measure';
import { choose, tiers, type Tier } from './quality';

// How fast is this graphics chip? Fill a small picture with the kind of
// arithmetic the room is made of, and time it. A chip that was resting takes a
// while to reach its full speed, so keep it busy and count the best run.
const side = 384,
  rounds = 48;

export async function stopwatch(renderer: T.WebGPURenderer, limit = 180, batch = 32) {
  const material = new T.NodeMaterial();
  material.fragmentNode = Fn(() => {
    const p = vec2(screenCoordinate.xy.mul(0.0137)).toVar();
    const sum = float(0).toVar();
    Loop(rounds, () => {
      p.assign(vec2(p.x.mul(1.31).add(p.y.sin()), p.y.mul(1.27).sub(p.x.cos())).fract().add(0.1));
      sum.addAssign(p.x.mul(p.y).sqrt());
    });
    return vec4(sum.mul(0.01), p.x, p.y, 1);
  })();
  material.depthTest = material.depthWrite = false;
  const quad = new T.QuadMesh(material);
  const target = new T.RenderTarget(side, side, { type: T.HalfFloatType, depthBuffer: false });
  const draw = (times: number) => {
    renderer.setRenderTarget(target);
    for (let i = 0; i < times; i++) quad.render(renderer);
    renderer.setRenderTarget(null);
  };
  try {
    // The first picture includes writing the shader.
    draw(1);
    await drained(renderer);
    let best = Infinity;
    for (const start = performance.now(); performance.now() - start < limit; ) {
      const from = performance.now();
      draw(batch);
      await drained(renderer);
      best = Math.min(best, (performance.now() - from) / batch);
    }
    return best;
  } finally {
    target.dispose();
    material.dispose();
  }
}

// Phones get the light level without a test. They could draw more for a while,
// but would grow hot and then slow down.
export const isPhone = () =>
  matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;

// Settles the level of quality and starts on the textures for it.
export async function appraise(renderer: T.WebGPURenderer, el: HTMLElement, asked?: Tier) {
  const known = asked ?? (isPhone() ? tiers.light : undefined);
  const finish = generateMaterials((known ?? tiers.full).finish);
  // It may fail before anyone waits for it. The caller still sees the error.
  finish.catch(() => {});
  const tier = known ?? choose(await stopwatch(renderer), el.clientWidth, el.clientHeight, devicePixelRatio);
  return { tier, finish };
}
