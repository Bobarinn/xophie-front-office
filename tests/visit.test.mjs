import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
import { callFlow } from '../src/call.ts';
import { Ember, Glide, Spring } from '../src/motion.ts';
import { murmur, rehearse } from '../src/rehearsal.ts';
import { pace } from '../src/pace.ts';

const run = (mover, target, seconds, rate) => {
  const path = [];
  for (let i = 0; i < Math.round(seconds * rate); i++) path.push(mover.step(target, 1 / rate));
  return path;
};

test('the camera arrives on time, without overshoot, at any frame rate', () => {
  const ends = [24, 60, 144].map((rate) => {
    const path = run(new Glide(0.9), 1, 0.9, rate);
    assert.ok(path.every((v, i) => v <= 1 && v >= (path[i - 1] ?? 0)));
    return path.at(-1);
  });
  for (const end of ends) assert.ok(Math.abs(end - 0.9) < 0.02, String(end));
});

test('hanging up during the move turns the camera back without a jump', () => {
  const lean = new Glide(0.9);
  run(lean, 1, 0.4, 60);
  const { value, speed } = lean;
  assert.ok(speed > 0.5);
  const next = lean.step(0, 1 / 60);
  assert.ok(Math.abs(next - value) < 0.03 && lean.speed > 0 && lean.speed < speed * 1.05);
  const back = run(lean, 0, 3, 60);
  assert.ok(Math.max(...back) < 1);
  assert.equal(back.at(-1), 0);
});

test('the plunger rebounds once, by less than a millimetre, and rests', () => {
  const plunger = new Spring(8, 0.52);
  plunger.value = 1;
  const path = run(plunger, 0, 0.6, 60).map((v) => v * 5);
  assert.ok(Math.min(...path) > -1 && Math.min(...path) < -0.2);
  assert.equal(path.at(-1), 0);
});

test('the wall follows phrases while the glass follows speech', () => {
  const voice = murmur(4000, 71);
  const swing = (ember) => {
    const path = Array.from({ length: 240 }, (_, i) => ember.step(voice((i * 1000) / 60), 1 / 60)).slice(60);
    let total = 0;
    for (let i = 1; i < path.length; i++) total += Math.abs(path[i] - path[i - 1]);
    return total;
  };
  const glass = swing(new Ember(0.06, 0.22)),
    room = swing(new Ember(0.32, 0.65));
  assert.ok(room < glass * 0.45, `${room} ${glass}`);
});

test('one activation makes one call', () => {
  const seen = [];
  const call = callFlow((phase) => seen.push(phase));
  assert.equal(call.ring(), true);
  assert.equal(call.ring(), false);
  call.setPhase('live');
  assert.equal(call.ring(), false);
  call.hangUp();
  call.hangUp();
  assert.deepEqual(seen, ['ringing', 'live', 'ended']);
  assert.throws(() => call.setPhase('booking'), RangeError);
});

test('hanging up silences every cue, and the next call starts clean', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const seen = [];
    let level = 0;
    const call = callFlow((phase) => seen.push(phase));
    call.ring();
    rehearse(call, (v) => (level = v));
    mock.timers.tick(900);
    call.hangUp();
    mock.timers.tick(60000);
    assert.deepEqual(seen, ['ringing', 'ended']);
    assert.equal(level, 0);

    call.ring();
    rehearse(call, (v) => (level = v));
    mock.timers.tick(1600);
    assert.equal(call.phase, 'live');
    mock.timers.tick(27000);
    assert.equal(call.phase, 'ended');
    assert.deepEqual(seen, ['ringing', 'ended', 'ringing', 'live', 'ended']);
  } finally {
    mock.timers.reset();
  }
});

test('late frames lower the resolution, and only late frames do', () => {
  const settle = (display, interval) => {
    const tempo = pace();
    for (let i = 0; i < 200; i++) tempo.resting(display);
    for (let i = 0; i < 120; i++) tempo.moving(interval);
    return tempo.scale;
  };
  assert.equal(settle(16.7, 16.7), 1);
  assert.equal(settle(8.3, 16.7), 1); // 120 Hz, drawn at 60
  assert.equal(settle(33.3, 33.3), 1); // a screen saving power
  assert.ok(settle(16.7, 25) < 1);
  assert.equal(settle(16.7, 200), 1); // another window took over

  const brief = pace();
  for (const gap of [16.7, 34, 16.7, 16.7, 50, ...Array(40).fill(16.7)]) brief.moving(gap);
  assert.equal(brief.scale, 1);
});
