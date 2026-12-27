import * as T from 'three/webgpu';
import { framing, type View } from './framing';

// Layer zero is shared by all cameras. Each additional pair switches a
// reflective finish for a simple version when capturing its surroundings.
export const layers = { plane: 1, diffusePlane: 2, probe: 3, diffuseProbe: 4 } as const;

export function visitorCamera() {
  const camera = new T.PerspectiveCamera(50, 1.6, 0.04, 80);
  camera.layers.enable(layers.plane); // Planar reflections.
  camera.layers.enable(layers.probe); // The brass and glass that use the HDR probe.
  return camera;
}

// Returns the distance that should be in focus.
export function compose(camera: T.PerspectiveCamera, width: number, height: number, view: View) {
  const { fov, at, yaw, sink, subject } = framing(width, height, view);
  camera.fov = fov;
  camera.aspect = width / height;
  camera.position.set(...at);
  camera.rotation.y = yaw;
  camera.setViewOffset(width, height, 0, sink, width, height);
  camera.updateMatrixWorld();
  return subject;
}
