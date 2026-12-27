import * as T from 'three/webgpu';
import {
  float,
  mix,
  normalWorld,
  positionWorld,
  smoothstep,
  step,
  texture3D,
  uniform,
  vec3,
} from 'three/tsl';
import { aperture, bounceSolver, bounds, grid, type Lamp, type Sources } from './bounce';

type Vec = T.Node<'vec3'>;

// Reflected daylight and lamplight, stored as an ambient cube at each point of
// the grid. Six blocks along the depth of one volume texture hold the faces.
export class RoomLight extends T.Light {
  readonly volume: T.Data3DTexture;
  readonly sky = uniform(new T.Color(0));
  readonly ground = uniform(new T.Color(0));
  readonly blinds = uniform(new T.Color(0));
  readonly hall = uniform(new T.Color(0));
  readonly fittings: ReturnType<typeof downlight>[] = [];
  private solver = bounceSolver();
  private texels: Uint16Array;
  private daylight = new Float32Array(0);
  private lamplight = new Float32Array(0);

  constructor() {
    super(0xffffff, 1);
    const { nx, ny, nz } = grid;
    this.texels = new Uint16Array(nx * ny * nz * 6 * 4);
    this.volume = new T.Data3DTexture(this.texels as Uint16Array<ArrayBuffer>, nx, ny, nz * 6);
    this.volume.type = T.HalfFloatType;
    this.volume.format = T.RGBAFormat;
    this.volume.minFilter = this.volume.magFilter = T.LinearFilter;
    this.volume.generateMipmaps = false;
    this.volume.needsUpdate = true;
  }

  // Light adds. Solve the desk lamp once at full strength, then scale it. Its
  // level can follow a voice on every frame without solving the room again.
  setLamp(lamps: Lamp[]) {
    const none = [0, 0, 0] as const;
    const beam = { towards: [1, 0, 0] as const, colour: none, spread: 0 };
    this.lamplight = this.solver
      .solve({ beam, sky: none, ground: none, passage: none, lamps })
      .slice();
  }

  level(lamp: number) {
    const { cells } = this.solver;
    const { daylight, lamplight } = this;
    const half = T.DataUtils.toHalfFloat;
    for (let c = 0; c < cells; c++)
      for (let f = 0; f < 6; f++) {
        const to = (f * cells + c) * 4,
          from = c * 18 + f * 3;
        for (let k = 0; k < 3; k++)
          this.texels[to + k] = half(daylight[from + k] + lamp * lamplight[from + k]);
        this.texels[to + 3] = 15360;
      }
    this.volume.needsUpdate = true;
  }

  update(sources: Sources) {
    this.daylight = this.solver.solve(sources).slice();
    // Mean radiosity of the slats, for their reflection in smooth finishes.
    const sent = this.solver.radiosity();
    const mean = [0, 0, 0];
    let n = 0;
    this.solver.patches.forEach((p, i) => {
      if (p.kind !== 'blinds') return;
      n++;
      for (let k = 0; k < 3; k++) mean[k] += sent[i * 3 + k];
    });
    this.blinds.value.setRGB(mean[0] / n, mean[1] / n, mean[2] / n).multiplyScalar(1 / Math.PI);
    this.sky.value.setRGB(...(sources.sky as [number, number, number]));
    this.ground.value.setRGB(...(sources.ground as [number, number, number]));
  }

  // Irradiance on a surface at p that faces n.
  at(p: Vec, n: Vec): Vec {
    const size = vec3(grid.nx, grid.ny, grid.nz);
    const lo = vec3(...bounds.min),
      span = vec3(...bounds.max).sub(lo);
    // Step off the surface so a wall reads the air in front of it.
    const q = p.add(n.mul(0.15)).sub(lo).div(span).mul(size);
    const cell = q.clamp(vec3(0.5), size.sub(0.5)).div(size);
    const back = step(0, n).oneMinus();
    const face = (axis: number, side: T.Node<'float'>) =>
      texture3D(this.volume, vec3(cell.xy, cell.z.add(side.add(axis * 2)).div(6))).level(float(0)).rgb;
    const w = n.mul(n);
    const room = face(0, back.x)
      .mul(w.x)
      .add(face(1, back.y).mul(w.y))
      .add(face(2, back.z).mul(w.z));
    // The staff passage has its own fitting. Room light dies out a metre in.
    const deep = smoothstep(2.02, 3.2, p.z.negate());
    let sum = mix(room, this.hall.mul(n.y.mul(0.16).add(1)), deep) as Vec;
    for (const fitting of this.fittings) sum = sum.add(fitting.at(p, n)) as Vec;
    return sum;
  }

  // What a polished or satin surface sees in direction d: the glowing window
  // where the reflection finds it, and the average of the room elsewhere.
  seen(p: Vec, d: Vec, roughness: T.Node<'float'>, irradiance: Vec): Vec {
    const room = irradiance.div(Math.PI);
    const reach = float(aperture.x).sub(p.x).div(d.x.max(0.02)).max(0);
    const hit = p.yz.add(d.yz.mul(reach));
    const blur = roughness.mul(roughness).mul(reach).mul(0.72).add(0.02);
    const edge = (x: T.Node<'float'>, a: number, b: number) =>
      smoothstep(blur.negate(), blur, x.sub(a)).mul(smoothstep(blur.negate(), blur, float(b).sub(x)));
    const mask = edge(hit.x, aperture.y0, aperture.y1)
      .mul(edge(hit.y, aperture.z0, aperture.z1))
      .mul(smoothstep(0.02, 0.12, d.x))
      .mul(step(p.x, aperture.x));
    const slope = d.y.div(d.xz.length().max(0.05));
    const open = float(1)
      .sub(slope.add(0.17).abs().mul(0.052).add(0.0024).div(0.059))
      .clamp(0, 1);
    const outside = mix(this.ground, this.sky, smoothstep(-0.12, 0.12, slope));
    return mix(room, mix(this.blinds, outside, open), mask) as Vec;
  }
}

// A recessed ceiling fitting on matt surfaces. It casts no visible shadow and
// has no highlight worth keeping, so a cosine and a cone are enough.
export function downlight(from: T.Vector3, to: T.Vector3, angle: number, soft: number, reach: number) {
  const colour = uniform(new T.Color(0));
  const aim = to.clone().sub(from).normalize();
  return {
    colour,
    at(p: Vec, n: Vec): Vec {
      const d = vec3(from).sub(p);
      const r = d.length().max(0.12);
      const l = d.div(r);
      const cone = smoothstep(Math.cos(angle), Math.cos(angle * (1 - soft)), l.dot(vec3(aim)).negate());
      const fade = r.div(reach).pow(4).oneMinus().clamp(0, 1).pow(2);
      return colour.mul(n.dot(l).max(0).mul(cone).mul(fade).div(r.pow(1.85))) as Vec;
    },
  };
}

class RoomLightNode extends T.AnalyticLightNode<RoomLight> {
  static get type() {
    return 'RoomLightNode';
  }
  setup(builder: T.NodeBuilder) {
    const { light } = this;
    if (!light) return undefined;
    const { context, material } = builder as unknown as {
      context: {
        irradiance: { addAssign(n: Vec): void };
        lightingModel: {
          indirectRadiance?: (
            at: (direction: Vec, roughness: T.Node<'float'>) => Vec,
            builder: T.NodeBuilder,
          ) => void;
        };
      };
      material: T.Material;
    };
    const irradiance = light.at(positionWorld, normalWorld).toVar();
    context.irradiance.addAssign(irradiance);
    // The globe and telephone already sample the desk probe. Lime plaster has
    // no visible reflection and covers half of the picture.
    if (['globe', 'Telephone resin', 'plaster', 'ceiling'].includes(material.name)) return undefined;
    const mirrored = ['stone', 'floor'].includes(material.name)
      ? smoothstep(0.9, 0.99, normalWorld.y).oneMinus()
      : float(1);
    context.lightingModel.indirectRadiance?.(
      (direction, roughness) => light.seen(positionWorld, direction, roughness, irradiance).mul(mirrored) as Vec,
      builder,
    );
    return undefined;
  }
}
(RoomLight as unknown as { registerNode(n: unknown): void }).registerNode(RoomLightNode);
