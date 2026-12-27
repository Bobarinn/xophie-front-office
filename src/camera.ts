import * as T from 'three/webgpu';

// Layer zero is shared by all cameras. Each additional pair switches a
// reflective finish for a simple version when capturing its surroundings.
export const layers = { plane: 1, diffusePlane: 2, probe: 3, diffuseProbe: 4 } as const;

export function visitorCamera(width: number, height: number) {
  const aspect = width / height;
  const vertical = T.MathUtils.clamp(50 * Math.pow(1.6 / aspect, 0.56), 41, 70);
  const camera = new T.PerspectiveCamera(vertical, aspect, 0.04, 80);
  camera.layers.enable(layers.plane); // Planar reflections.
  camera.layers.enable(layers.probe); // The brass and glass that use the HDR probe.
  camera.position.set(-0.975, 1.56, 1.815);
  const landscape = T.MathUtils.smoothstep(aspect, 0.52, 1.32);
  camera.rotation.y = T.MathUtils.lerp(-0.605, -0.443, landscape);
  // Off-axis framing retains vertical jambs and borrows foreground from below the horizon.
  camera.setViewOffset(width, height, 0, Math.round(0.097 * height), width, height);
  camera.updateProjectionMatrix();
  return camera;
}
