import * as T from 'three/webgpu';
import {
  Fn,
  If,
  Loop,
  agxToneMapping,
  cameraProjectionMatrix,
  cameraViewMatrix,
  float,
  getViewPosition,
  hash,
  instanceIndex,
  luminance,
  mix,
  positionGeometry,
  sRGBTransferOETF,
  screenCoordinate,
  screenUV,
  smoothstep,
  texture,
  uniform,
  uv,
  varying,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { aperture } from './bounce';
import { interleaved } from './penumbra';
import type { Tier } from './quality';

type F = T.Node<'float'>;
type V2 = T.Node<'vec2'>;
type V3 = T.Node<'vec3'>;
type V4 = T.Node<'vec4'>;

// Focus sits on the bell and the front of the lamp. The blur of a point at
// infinity is a share of the picture height, as with a 28 mm lens at f/2.8.
const focus = { distance: 2.2, infinity: 0.0062 };

// Fine silver grain, tileable. A light blur gives clumps of about a pixel and
// a half, and the variance is restored afterwards.
function emulsion() {
  const n = 256;
  let state = 4177;
  const rand = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
  const noise = Float32Array.from(
    { length: n * n * 3 },
    () => Math.sqrt(-2 * Math.log(rand() + 1e-9)) * Math.cos(2 * Math.PI * rand()),
  );
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      for (let k = 0; k < 3; k++) {
        let sum = 0;
        for (let j = -1; j <= 1; j++)
          for (let i = -1; i <= 1; i++)
            sum +=
              noise[3 * (((y + j) & (n - 1)) * n + ((x + i) & (n - 1))) + k] *
              (i ? 0.55 : 1) *
              (j ? 0.55 : 1);
        data[4 * (y * n + x) + k] = Math.max(0, Math.min(255, 128 + sum * 26));
      }
  const map = new T.DataTexture(data, n, n);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.minFilter = map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

// The picture is exposed once whenever the light or the view changes. Dust and
// grain are laid over that exposure, so an idle page repeats only the print.
export function photographic(
  renderer: T.WebGPURenderer,
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  key: T.DirectionalLight,
  { beam: steps, blur: count, motes }: Tier,
) {
  const target = (samples = 0, depthBuffer = false) =>
    new T.RenderTarget(1, 1, { type: T.HalfFloatType, samples, depthBuffer, generateMipmaps: false });
  const plate = target(4, true);
  plate.depthTexture = new T.DepthTexture(1, 1);
  const air = target(),
    dust = target(),
    print = target();
  const down = Array.from({ length: 6 }, () => target());
  const up = Array.from({ length: 5 }, () => target());

  const look = {
    exposure: uniform(1),
    balance: uniform(new T.Vector3(1, 1, 1)),
    contrast: uniform(1),
    saturation: uniform(1),
    shadows: uniform(new T.Vector3(0, 0, 0)),
    haze: uniform(0.013),
    glow: uniform(0.05),
    grain: uniform(0.015),
    focus: uniform(focus.distance),
  };
  const inverse = uniform(new T.Matrix4()),
    world = uniform(new T.Matrix4()),
    eye = uniform(new T.Vector3());
  const towards = uniform(new T.Vector3(1, 0, 0)),
    sun = uniform(new T.Color(0));
  const shadowMatrix = uniform(key.shadow.matrix);
  const size = uniform(new T.Vector2(1, 1)),
    airSize = uniform(new T.Vector2(1, 1));
  const clock = uniform(0),
    grainShift = uniform(new T.Vector2(0.31, 0.77)),
    grainSize = uniform(1);

  const pass = (name: string, node: T.Node) => {
    const material = new T.NodeMaterial();
    material.name = name;
    material.fragmentNode = node;
    material.depthTest = material.depthWrite = false;
    return new T.QuadMesh(material);
  };
  const into = (to: T.RenderTarget, quad: T.QuadMesh) => {
    renderer.setRenderTarget(to);
    quad.render(renderer);
  };

  // Light scattered toward the eye by a strongly forward-scattering haze.
  const phase = (cosine: F) => {
    const g = 0.45;
    return float((1 - g * g) / (4 * Math.PI)).div(
      float(1 + g * g)
        .sub(cosine.mul(2 * g))
        .pow(1.5),
    );
  };
  const inSun = (p: V3) => {
    const s = shadowMatrix.mul(vec4(p, 1)).xyz as V3;
    const depth = (key.shadow.map as T.RenderTarget).depthTexture!;
    return float(texture<'float'>(depth, vec2(s.x, s.y.oneMinus())).compare(s.z.sub(0.0002)));
  };

  // Direct sun fills a sheared box behind the window. Clip the view ray to that
  // box first and spend every step inside it.
  const shafts = Fn(() => {
    const p = uv();
    const depth = texture(plate.depthTexture!, p).r as F;
    const view = getViewPosition(p, depth, inverse) as V3;
    const ray = (world.mul(vec4(view, 1)).xyz as V3).sub(eye).toVar();
    const reach = ray.length().toVar();
    const dir = ray.div(reach).toVar();
    const slope = towards.yz.div(towards.x.max(0.05));
    const shear = (v: V3, from: number) => vec3(v.x, v.yz.add(slope.mul(float(from).sub(v.x))));
    const a = shear(eye, 2.5),
      b = shear(dir, 0);
    const safe = b.sign().add(b.equal(0).toVec3()).mul(b.abs().max(1e-5));
    const near = vec3(-2.5, aperture.y0, aperture.z0).sub(a).div(safe),
      far = vec3(2.5, aperture.y1, aperture.z1).sub(a).div(safe);
    const enter = near.min(far),
      leave = near.max(far);
    const start = enter.x.max(enter.y).max(enter.z).max(0.12).toVar(),
      end = leave.x.min(leave.y).min(leave.z).min(reach).toVar();
    const span = end.sub(start).max(0).toVar();
    const light = float(0).toVar();
    If(span.greaterThan(0.002), () => {
      // A 3 × 3 magic square. The print averages the same footprint, which
      // cancels the pattern and leaves the equivalent of nine times the steps.
      const cell = screenCoordinate.xy.floor().mod(3).toVar();
      const order = cell.x.mul(7).add(cell.y.mul(4)).add(cell.x.mul(cell.y).mul(3)).mod(9);
      const offset = order.add(0.5).div(9).toVar();
      Loop(steps, ({ i }) => {
        const t = start.add(span.mul(float(i).add(offset).div(steps)));
        light.addAssign(inSun((eye as unknown as V3).add(dir.mul(t))));
      });
      light.mulAssign(span.div(steps).mul(phase(dir.dot(towards))));
    });
    return vec4(light, view.z.negate(), 0, 1);
  });

  const spread = (map: T.Texture, at: V2, texel: V2) => {
    // Thirteen bilinear reads in five overlapping boxes. Bright slats keep
    // their place as they pass down the chain instead of flickering.
    const s = (x: number, y: number) => texture(map, at.add(texel.mul(vec2(x, y)))) as V4;
    const inner = s(-1, -1).add(s(1, -1)).add(s(-1, 1)).add(s(1, 1)).mul(0.125);
    const cross = s(0, -2).add(s(0, 2)).add(s(-2, 0)).add(s(2, 0)).mul(0.0625);
    const corners = s(-2, -2).add(s(2, -2)).add(s(-2, 2)).add(s(2, 2)).mul(0.03125);
    return inner.add(cross).add(corners).add(s(0, 0).mul(0.125));
  };
  const tent = (map: T.Texture, at: V2, texel: V2) => {
    const s = (x: number, y: number) => texture(map, at.add(texel.mul(vec2(x, y)))) as V4;
    return s(0, 0)
      .mul(4)
      .add(s(1, 0).add(s(-1, 0)).add(s(0, 1)).add(s(0, -1)).mul(2))
      .add(s(1, 1).add(s(-1, 1)).add(s(1, -1)).add(s(-1, -1)))
      .div(16);
  };

  // Combine the room with its air. Alpha holds the radius of the blur disc in
  // pixels, so the next pass needs one texture for both colour and focus.
  const develop = Fn(() => {
    const p = uv();
    const depth = texture(plate.depthTexture!, p).r as F;
    const view = getViewPosition(p, depth, inverse) as V3;
    const distance = view.z.negate().toVar();
    const texel = vec2(1).div(airSize);
    let sum: F = float(0),
      weight: F = float(1e-4);
    for (let y = -1; y <= 1; y++)
      for (let x = -1; x <= 1; x++) {
        const s = texture(air.texture, p.add(texel.mul(vec2(x, y)))) as V4;
        const w = s.g.sub(distance).abs().div(distance).mul(-14).exp().add(0.002);
        sum = sum.add(s.r.mul(w));
        weight = weight.add(w);
      }
    const beam = sum.div(weight).mul(look.haze);
    const x = world.mul(vec4(view, 1)).x;
    // The landscape is a backdrop just behind the glass. Focus it at infinity.
    const far = mix(float(1).sub(look.focus.div(distance)).max(0), float(1), x.greaterThan(2.66).toFloat());
    // Blur at infinity grows as the lens focuses closer.
    const radius = far.mul(float(focus.distance).div(look.focus)).mul(focus.infinity / 2).mul(size.y);
    const room = (texture(plate.texture, p) as V4).rgb;
    return vec4(room.add(sun.mul(beam)), radius);
  });

  const defocus = (p: V2) => {
    const centre = texture(print.texture, p) as V4;
    const radius = centre.a.toVar();
    const colour = centre.rgb.toVar();
    If(radius.greaterThan(0.45), () => {
      const sum = colour.toVar(),
        weight = float(1).toVar();
      // Turn the pattern at each pixel. A point of light then blurs to a disc
      // instead of a star, and the grain covers what noise is left.
      const turn = interleaved().toVar();
      const cs = turn.cos().toVar(),
        sn = turn.sin().toVar();
      for (let i = 0; i < count; i++) {
        const r = Math.sqrt((i + 0.6) / count),
          a = i * 2.39996323;
        const x = r * Math.cos(a),
          y = r * Math.sin(a);
        const offset = vec2(cs.mul(x).sub(sn.mul(y)), sn.mul(x).add(cs.mul(y))).mul(radius);
        const s = texture(print.texture, p.add(offset.div(size))).level(float(0)) as V4;
        // Sharper samples belong to something nearer. Keep them out.
        const w = s.a.sub(radius.mul(r)).add(0.8).clamp(0.02, 1);
        sum.addAssign(s.rgb.mul(w));
        weight.addAssign(w);
      }
      colour.assign(sum.div(weight));
    });
    return colour;
  };

  const noise = emulsion();
  const finish = Fn(() => {
    const p = uv();
    const scattered = tent(up[0].texture, p, vec2(1).div(airSize)).rgb;
    const lit = mix(defocus(p), scattered, look.glow).add((texture(dust.texture, p) as V4).rgb);
    const q = p.sub(vec2(0.5)).mul(vec2(size.x.div(size.y), 1));
    const falloff = float(1).add(q.dot(q).mul(0.24)).pow(-2);
    const developed = agxToneMapping(lit.mul(look.balance).mul(falloff), look.exposure) as V3;
    // Grade in display light: contrast about a mid grey, then saturation.
    // Raising each channel alone turns dark timber red, so most of the curve
    // follows luminance.
    const base = developed.max(0.0001);
    const each = base.div(0.18).pow(vec3(look.contrast)).mul(0.18);
    const whole = base.mul(luminance(base).div(0.18).pow(look.contrast.sub(1)));
    const curve = mix(each, whole, 0.7);
    const grey = luminance(curve);
    const colour = mix(vec3(grey), curve, look.saturation)
      .add(look.shadows.mul(grey.mul(-9).exp()))
      .clamp(0, 1);
    const encoded = sRGBTransferOETF(colour) as V3;
    const g = (texture(noise, screenCoordinate.xy.div(grainSize.mul(256)).add(grainShift)) as V4).rgb
      .sub(0.5)
      .mul(4);
    const tone = luminance(encoded);
    const density = tone.mul(tone.oneMinus()).mul(3.1).add(0.22);
    const silver = mix(vec3(g.g), g, 0.32).mul(look.grain).mul(density);
    return vec4(encoded.add(silver).clamp(0, 1), 1);
  });

  // Motes drift through the whole room and show only where sunlight finds them.
  function floating() {
    const seed = float(instanceIndex);
    const r = (k: number) => hash(seed.mul(7).add(k)) as F;
    const swirl = (k: number) =>
      clock
        .mul(r(k).mul(0.21).add(0.1))
        .add(r(k + 1).mul(6.28))
        .sin()
        .mul(0.055);
    const along = vec3(
      r(1).add(clock.mul(0.0021)),
      r(2).add(clock.mul(r(3).sub(0.62).mul(0.0052))),
      r(4).sub(clock.mul(0.0016)),
    ).fract();
    const centre = along
      .mul(vec3(4.6, 2.3, 3.7))
      .add(vec3(-2.2, 0.35, -1.92))
      .add(vec3(swirl(3), swirl(4).mul(0.7), swirl(5)));
    const seen = cameraViewMatrix.mul(vec4(centre, 1));
    const clip = cameraProjectionMatrix.mul(seen);
    // Real motes are far smaller than a pixel. Keep the footprint constant and
    // carry distance and size in the brightness.
    const width = airSize.y.div(720).mul(1.15).max(1);
    const material = new T.NodeMaterial();
    material.vertexNode = vec4(
      clip.xy.add(positionGeometry.xy.mul(width.mul(4)).div(airSize).mul(clip.w)),
      clip.z,
      clip.w,
    );
    const at = varying(centre) as unknown as V3;
    const range = varying(seen.z.negate()) as unknown as F;
    const mass = varying(r(6).pow(5).mul(0.94).add(0.06)) as unknown as F;
    material.fragmentNode = Fn(() => {
      const d = uv().sub(0.5).length().mul(2);
      const disc = d.mul(d).mul(-4.5).exp();
      const front = smoothstep(0, 0.04, (texture(air.texture, screenUV) as V4).g.sub(range));
      const reach = at.sub(eye);
      const strength = phase(reach.normalize().dot(towards))
        .mul(range.mul(range).add(0.6).reciprocal())
        .mul(smoothstep(0.25, 0.7, range));
      const visible = inSun(at).mul(front).mul(at.x.lessThan(2.44).toFloat());
      return vec4(sun.mul(disc.mul(mass).mul(strength).mul(visible).mul(look.haze).mul(4.2)), 1);
    })();
    material.transparent = true;
    material.blending = T.AdditiveBlending;
    material.depthTest = material.depthWrite = false;
    const mesh = new T.Mesh(new T.PlaneGeometry(1, 1), material) as unknown as T.Mesh & { count: number };
    mesh.count = motes;
    mesh.frustumCulled = false;
    const scene = new T.Scene();
    scene.add(mesh);
    return scene;
  }

  // The shadow map exists after the first exposure. Build these afterwards.
  let optics: ReturnType<typeof assemble> | undefined;
  function assemble() {
    const texelOf = (t: T.RenderTarget) => {
      const value = uniform(new T.Vector2(1, 1));
      return { value, set: () => value.value.set(1 / t.width, 1 / t.height) };
    };
    const texels: ReturnType<typeof texelOf>[] = [];
    const texel = (t: T.RenderTarget) => {
      const node = texelOf(t);
      texels.push(node);
      return node.value as unknown as V2;
    };
    const falling = down.map((_, i) => {
      const from = i ? down[i - 1] : print;
      return pass('Glow ' + i, vec4(spread(from.texture, uv(), texel(from)).rgb.max(0), 1));
    });
    const rising = up.map((_, i) => {
      const wide = i === up.length - 1 ? down[i + 1] : up[i + 1];
      return pass(
        'Halo ' + i,
        vec4(mix((texture(down[i].texture, uv()) as V4).rgb, tent(wide.texture, uv(), texel(wide)).rgb, 0.66), 1),
      );
    });
    const output = new T.RenderPipeline(renderer, finish());
    output.outputColorTransform = false;
    return {
      shafts: pass('Sunbeams', shafts()),
      develop: pass('Develop', develop()),
      falling,
      rising,
      output,
      floating: floating(),
      measure: () => texels.forEach((t) => t.set()),
    };
  }

  let width = 0,
    height = 0;
  function resize(w: number, h: number) {
    if (w === width && h === height) return;
    width = w;
    height = h;
    plate.setSize(w, h);
    print.setSize(w, h);
    const half = (n: number, k: number) => Math.max(1, Math.round(n / 2 ** k));
    air.setSize(half(w, 1), half(h, 1));
    dust.setSize(half(w, 1), half(h, 1));
    down.forEach((t, i) => t.setSize(half(w, i + 1), half(h, i + 1)));
    up.forEach((t, i) => t.setSize(half(w, i + 1), half(h, i + 1)));
    size.value.set(w, h);
    airSize.value.set(air.width, air.height);
  }

  return {
    look,
    // Everything that depends on the room, the light or the view.
    expose(w: number, h: number) {
      resize(w, h);
      renderer.setRenderTarget(plate);
      renderer.render(scene, camera);
      const parts = (optics ??= assemble());
      parts.measure();
      inverse.value.copy(camera.projectionMatrixInverse);
      world.value.copy(camera.matrixWorld);
      eye.value.setFromMatrixPosition(camera.matrixWorld);
      towards.value.copy(key.position).sub(key.target.position).normalize();
      sun.value.copy(key.color).multiplyScalar(key.intensity);
      into(air, parts.shafts);
      into(print, parts.develop);
      parts.falling.forEach((quad, i) => into(down[i], quad));
      for (let i = up.length - 1; i >= 0; i--) into(up[i], parts.rising[i]);
      renderer.setRenderTarget(null);
    },
    // Dust and grain move between exposures. `pixels` is the number of device
    // pixels per picture pixel, which keeps the grain the same size on screen.
    finish(seconds: number, pixels: number) {
      if (!optics) return;
      clock.value = seconds;
      grainSize.value = pixels;
      const frame = Math.floor(seconds * 24);
      grainShift.value.set((frame * 0.754877666 + 0.31) % 1, (frame * 0.569840296 + 0.77) % 1);
      renderer.setRenderTarget(dust);
      renderer.render(optics.floating, camera);
      renderer.setRenderTarget(null);
      optics.output.render();
    },
  };
}
export type Look = ReturnType<typeof photographic>['look'];
