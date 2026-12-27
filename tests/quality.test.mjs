import assert from 'node:assert/strict';
import test from 'node:test';
import { choose, frameTime, named, pixels, tiers } from '../src/quality.ts';

const m2 = 0.212,
  // By its published speed, an M1 needs about 1.4 times as long.
  m1 = m2 * 1.4;

test('an M2 draws the full picture on its own screen and at 1440p', () => {
  assert.equal(choose(m2, 1440, 900, 2), tiers.full);
  assert.equal(choose(m2, 2560, 1440, 1), tiers.full);
});

test('an M1 draws a size it can keep up at 60 frames a second', () => {
  const tier = choose(m1, 2560, 1440, 1);
  assert.equal(tier, tiers.balanced);
  assert.ok(frameTime(tier, m1, 2560, 1440, 1) < 1000 / 60);
});

test('a small window is drawn in full even by a slower chip', () => {
  assert.equal(choose(m1, 1024, 768, 1), tiers.full);
});

test('a chip that manages neither gets the light level', () => {
  assert.equal(choose(m2 * 6, 1440, 900, 2), tiers.light);
  assert.equal(choose(Infinity, 1440, 900, 2), tiers.light);
});

test('each level draws fewer pixels than the one above', () => {
  for (const [w, h, ratio] of [[1440, 900, 2], [2560, 1440, 1], [390, 844, 3]]) {
    const [a, b, c] = [tiers.full, tiers.balanced, tiers.light].map((tier) => pixels(tier, w, h, ratio));
    assert.ok(a > b, `${w} full`);
    assert.ok(w < 500 || b > c, `${w} balanced`);
  }
});

test('the address can name a level, and nothing else', () => {
  assert.equal(named('light'), tiers.light);
  for (const name of ['toString', '__proto__', '', 'ultra', null]) assert.equal(named(name), undefined);
});
