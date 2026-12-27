import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { framing, sight } from '../src/framing.ts';
import { bellArea, place } from '../src/overlay/placement.ts';

test('the words are placed with the same view as the 3D camera', () => {
  const points = [[0.028, 1.03, 0.025], [-0.327, 1.5, -2], [1, 1.6, -1.2], [2.5, 0.4, 1]];
  for (const [w, h] of [[1920, 1200], [390, 844], [844, 390], [820, 1180], [3440, 1440]])
    for (const view of [
      { lean: 0, x: 0, y: 0, raise: 0 },
      { lean: 1, x: 0.7, y: -0.4, raise: 0.2 },
      { lean: 0.3, x: -1, y: 1, raise: 0.1, margin: 1.2 },
    ]) {
      const camera = new PerspectiveCamera(50, w / h, 0.04, 80);
      const { fov, at, yaw, sink } = framing(w, h, view);
      camera.fov = fov;
      camera.position.set(...at);
      camera.rotation.y = yaw;
      camera.setViewOffset(w, h, 0, sink, w, h);
      camera.updateMatrixWorld();
      const see = sight(w, h, view);
      for (const p of points) {
        const q = new Vector3(...p).project(camera);
        const { x, y } = see(p);
        assert.ok(Math.abs(x - ((q.x + 1) / 2) * w) < 0.01 && Math.abs(y - ((1 - q.y) / 2) * h) < 0.01);
      }
    }
});

test('a phone, a sideways phone and a desktop get their own layout', () => {
  assert.equal(place(390, 844).layout, 'stacked');
  assert.equal(place(844, 390).layout, 'low');
  assert.equal(place(1440, 900).layout, 'wide');
});

test('the brass bell is always large enough to tap', () => {
  for (const [w, h] of [[320, 568], [390, 844], [844, 390], [1440, 900]]) {
    const { x, y, width, height } = bellArea(w, h, { lean: 0, x: 0, y: 0, raise: 0.15 });
    assert.ok(width >= 48 && height >= 48);
    assert.ok(x > 0 && x + width < w && y > 0 && y + height < h);
  }
});
