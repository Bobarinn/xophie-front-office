import * as T from 'three/webgpu';

// Layer zero is shared by all cameras. Each additional pair switches a
// reflective finish for a simple version when capturing its surroundings.
export const layers = { plane: 1, diffusePlane: 2, probe: 3, diffuseProbe: 4 } as const;

// Where a visitor stands, and where they lean in to the counter once they ring.
// `sink` shows more of the picture below the horizon without tilting the
// camera, so walls stay upright. `subject` is the distance held in focus.
const visitor = { at: [-0.975, 1.56, 1.815], wide: -0.443, tall: -0.5, sink: 0.097, subject: 2.2 };
const counter = { at: [-0.47, 1.215, 1.05], wide: -0.41, tall: -0.47, sink: -0.045, subject: 1.3 };

// The pointer moves the visitor's head by this much, in metres.
const sway = { x: 0.045, y: 0.022, hold: 0.62 };

// `raise` moves the picture up by a share of its height, to keep the bell clear
// of anything laid over the bottom edge on a narrow screen.
export type View = { lean: number; x: number; y: number; raise: number };
export const standing: View = { lean: 0, x: 0, y: 0, raise: 0 };

export function visitorCamera() {
  const camera = new T.PerspectiveCamera(50, 1.6, 0.04, 80);
  camera.layers.enable(layers.plane); // Planar reflections.
  camera.layers.enable(layers.probe); // The brass and glass that use the HDR probe.
  return camera;
}

// Returns the distance that should be in focus.
export function compose(camera: T.PerspectiveCamera, width: number, height: number, view: View) {
  const { lerp, clamp, smoothstep } = T.MathUtils;
  const aspect = width / height,
    landscape = smoothstep(aspect, 0.52, 1.32);
  const between = (pick: (pose: typeof visitor) => number) => lerp(pick(visitor), pick(counter), view.lean);
  const subject = between((p) => p.subject);
  const yaw = between((p) => lerp(p.tall, p.wide, landscape));
  const dx = view.x * sway.x,
    dy = view.y * sway.y;
  camera.fov = clamp(50 * Math.pow(1.6 / aspect, 0.56), 41, 70);
  camera.aspect = aspect;
  camera.position.set(
    between((p) => p.at[0]) + dx * Math.cos(yaw),
    between((p) => p.at[1]) + dy,
    between((p) => p.at[2]) - dx * Math.sin(yaw),
  );
  // Turn back toward the bell as the head moves, so it stays nearly still and
  // the room slides behind it.
  camera.rotation.y = yaw + (dx / subject) * sway.hold;
  const focal = height / (2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2)));
  const sink = (between((p) => p.sink) + view.raise) * height + (dy / subject) * sway.hold * focal;
  camera.setViewOffset(width, height, 0, sink, width, height);
  camera.updateMatrixWorld();
  return subject;
}
