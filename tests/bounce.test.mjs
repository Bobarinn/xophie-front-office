import assert from 'node:assert/strict';
import test from 'node:test';
import { bounceSolver, clearance } from '../src/bounce.ts';

const solver = bounceSolver();
const none = [0, 0, 0];
const dark = { beam: { towards: [1, 0, 0], colour: none, spread: 0 }, sky: none, ground: none, passage: none, lamps: [] };
const day = {
  beam: { towards: [0.8, 0.56, -0.2], colour: [7, 6.5, 5.5], spread: 0.01 },
  sky: [1.2, 1.4, 1.6],
  ground: [0.5, 0.5, 0.4],
  passage: [0.3, 0.2, 0.1],
  lamps: [{ at: [0.605, 1.31, -0.24], reach: 4.2, colour: [0.4, 0.3, 0.2] }],
};
const total = (values) => values.reduce((a, b) => a + b, 0);

test('every patch sees a closed room', () => {
  const n = solver.patches.length;
  for (let i = 0; i < n; i++) {
    const sum = total(solver.view.subarray(i * n, (i + 1) * n));
    assert.ok(Math.abs(sum - 1) < 1e-3, `patch ${i} sees ${sum}`);
  }
});

test('a room without a source stays dark', () => {
  assert.equal(total(solver.solve(dark)), 0);
});

test('light is finite, positive and adds up', () => {
  const both = solver.solve(day).slice();
  assert.ok(both.every((v) => Number.isFinite(v) && v >= 0));
  assert.ok(total(both) > 0);
  // The lamp is solved once and scaled, which is only right if light adds.
  const lamp = solver.solve({ ...dark, lamps: day.lamps }).slice();
  const rest = solver.solve({ ...day, lamps: [] });
  both.forEach((v, i) => assert.ok(Math.abs(v - lamp[i] - rest[i]) < 1e-3 * (1 + v)));
});

test('six reflections carry nearly all of the light', () => {
  const six = total(solver.solve(day, 6));
  const many = total(solver.solve(day, 60));
  assert.ok(many >= six);
  assert.ok((many - six) / many < 0.03, `tail ${(many - six) / many}`);
});

test('the sun lands on the floor and never on the ceiling', () => {
  solver.solve({ ...dark, beam: day.beam });
  const landing = solver.landing();
  const on = (pick) => solver.patches.reduce((sum, p, i) => sum + (pick(p) ? landing[i * 3] * p.area : 0), 0);
  assert.ok(on((p) => p.normal[1] === 1 && p.at[1] === 0) > 0);
  assert.equal(on((p) => p.normal[1] === -1), 0);
});

test('slats pass most light along their tilt and none when steep', () => {
  assert.ok(clearance(-0.17) > 0.9);
  assert.ok(clearance(0.3) < clearance(0));
  assert.equal(clearance(3), 0);
});
