import assert from 'node:assert/strict';
import test from 'node:test';
import { makeSurface } from '../src/surfaces.ts';

const names = ['oak', 'stone', 'plaster', 'concrete', 'brass'];
const maps = Object.fromEntries(names.map((name) => [name, makeSurface(name)]));

test('generating the finishes in a different worker order produces the same maps', () => {
  for (const name of [...names].reverse()) {
    const first = maps[name],
      next = makeSurface(name);
    for (const key of ['colour', 'normalFinish']) {
      assert.equal(first[key].length, first.width * first.height * 4);
      assert.ok(Buffer.from(first[key].buffer).equals(Buffer.from(next[key].buffer)), name + ' ' + key);
    }
  }
});

test('each finish has a nonconstant colour and roughness, with unit length tangent space normals', () => {
  const average = {};
  for (const [name, { colour, normalFinish: n }] of Object.entries(maps)) {
    let error = 0,
      lo = 255,
      hi = 0,
      min = 255,
      max = 0,
      roughness = 0;
    for (let i = 0; i < n.length; i += 4) {
      const x = n[i] - 128,
        y = n[i + 1] - 128,
        z = n[i + 2] - 128;
      error = Math.max(error, Math.abs(Math.sqrt(x * x + y * y + z * z) - 127));
      lo = Math.min(lo, n[i + 3]);
      hi = Math.max(hi, n[i + 3]);
      min = Math.min(min, colour[i + 1]);
      max = Math.max(max, colour[i + 1]);
      roughness += n[i + 3];
    }
    assert.ok(error < 1, name + ' normal');
    assert.ok(lo > 0 && hi < 255 && hi - lo > 20, name + ' finish');
    assert.ok(max - min > 25, name + ' colour');
    average[name] = roughness / (n.length / 4) / 255;
  }
  assert.ok(average.brass < average.stone && average.stone < average.concrete);
  assert.ok(average.concrete < average.oak && average.oak < average.plaster);
});

test('wrapping across a tile edge stays within the natural variation on that axis', () => {
  for (const [name, { width: w, height: h, colour: c }] of Object.entries(maps)) {
    let dx = 0,
      dy = 0,
      seamX = 0,
      seamY = 0;
    const diff = (p, q) => Math.abs(c[4 * p + 1] - c[4 * q + 1]);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (x > 0) dx += diff(i, i - 1);
        else seamX += diff(i, i + w - 1);
        if (y > 0) dy += diff(i, i - w);
        else seamY += diff(i, i + w * (h - 1));
      }
    }
    assert.ok(seamX < (1.8 * dx) / (w - 1), name + ' horizontal wrap');
    assert.ok(seamY < (1.8 * dy) / (h - 1), name + ' vertical wrap');
    if (name === 'oak') assert.ok(dx > dy * 1.6, 'oak grain runs up each board');
  }
});
