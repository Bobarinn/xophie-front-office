import * as T from 'three/webgpu';

// A small part of an exterior tree lies beyond the edge of the view. Its
// branches and individual leaves interrupt rays *before* they hit the slats.
export function exteriorShade(scene: T.Scene) {
  let seed = 732;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const vertices: number[] = [];
  const point = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
  function face(a: T.Vector3, b: T.Vector3, c: T.Vector3) {
    vertices.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  }
  function shoot(a: T.Vector3, dir: T.Vector3, depth: number) {
    const b = a.clone().add(dir);
    const d = point(1, 0, 0)
      .cross(dir)
      .normalize()
      .multiplyScalar(0.0017 * Math.pow(1.82, depth));
    const l = a.clone().sub(d),
      r = a.clone().add(d);
    const p = b.clone().sub(d.multiplyScalar(0.73)),
      q = b.clone().add(d);
    face(l, r, q);
    face(l, q, p);
    if (depth > 0) {
      for (const sign of [-1, 1]) {
        const axis = point(1, random() - 0.5, random() - 0.5).normalize();
        const v = dir
          .clone()
          .applyAxisAngle(axis, sign * (0.27 + 0.59 * random()))
          .multiplyScalar(0.61 + 0.21 * random());
        shoot(b, v, depth - 1);
      }
    }
    if (depth > 1) return;
    const leafCount = 11 + Math.floor(random() * 13);
    for (let i = 0; i < leafCount; i++) {
      const center = b
        .clone()
        .lerp(a, random() * 0.76)
        .add(point(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(0.31));
      const len = 0.034 + 0.045 * random(),
        width = len * (0.26 + 0.18 * random());
      const v = point(random() - 0.5, random() - 0.67, random() - 0.5)
        .normalize()
        .multiplyScalar(len);
      const span = v
        .clone()
        .cross(point(1, random() - 0.5, random() - 0.5))
        .normalize()
        .multiplyScalar(width);
      const tip = center.clone().add(v),
        base = center.clone().sub(v);
      face(tip, center.clone().add(span), base);
      face(base, center.clone().sub(span), tip);
    }
  }
  shoot(point(5.26, 1.55, 3.72), point(-0.12, 0.53, -0.72), 4);
  shoot(point(5.04, 4.06, 0.9), point(-0.24, -0.58, -0.42), 4);
  shoot(point(4.79, 3.54, -2.75), point(0.11, -0.36, 0.57), 4);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  const m = new T.MeshBasicMaterial({ side: T.DoubleSide });
  const tree = new T.Mesh(g, m);
  tree.castShadow = true;
  tree.name = 'Street canopy beyond the south window';
  scene.add(tree);
}
