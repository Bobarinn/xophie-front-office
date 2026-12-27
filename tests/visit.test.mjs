import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
import { callFlow } from '../src/call.ts';
import { Ember, Glide, Spring } from '../src/motion.ts';
import { murmur } from '../src/murmur.ts';
import { sampleCall, script } from '../src/sample-call.ts';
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
  const call = callFlow(({ phase }) => seen.push(phase));
  assert.equal(call.ring(), true);
  assert.equal(call.ring(), false);
  call.setPhase('live');
  assert.equal(call.ring(), false);
  call.hangUp();
  call.hangUp();
  assert.deepEqual(seen, ['ringing', 'live', 'ended']);
  assert.throws(() => call.setPhase('booking'), RangeError);
});

// The office as the sample call sees it, without a page or a picture.
function desk() {
  const seen = { phases: [], captions: [], log: [], card: {}, level: 0, byVisitor: [] };
  const call = callFlow(({ phase, byVisitor }) => {
    seen.phases.push(phase);
    seen.byVisitor.push(byVisitor);
    if (phase === 'ringing') Object.assign(seen, { captions: [], log: [], card: {} });
    if (phase !== 'live') seen.level = 0;
  });
  const office = {
    setPhase: call.setPhase,
    setVoiceLevel: (level) => (seen.level = level),
    pushCaption: (who, text) => seen.captions.push([who, text]),
    pushLogEntry: (text) => seen.log.push(text),
    setAppointment: (fields) => Object.assign(seen.card, fields),
  };
  const ring = () => {
    if (call.ring()) sampleCall(office, call.signal);
  };
  return { call, ring, seen };
}
const timed = (work) => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    work((ms) => mock.timers.tick(ms));
  } finally {
    mock.timers.reset();
  }
};

test('hanging up drops everything that had not happened yet', () =>
  timed((pass) => {
    const { call, ring, seen } = desk();
    ring();
    pass(9000);
    assert.deepEqual(seen.card, { reason: 'Chipped tooth' });
    const { captions, log } = seen;
    assert.equal(captions.length, 3);
    call.hangUp();
    pass(60000);
    assert.deepEqual(seen.phases, ['ringing', 'live', 'ended']);
    assert.deepEqual(seen.byVisitor, [true, false, true]);
    assert.equal(captions.length, 3);
    assert.equal(log.length, 2);
    assert.equal(seen.level, 0);
  }));

test('the sample call books one appointment and ends by itself, every time', () =>
  timed((pass) => {
    const { call, ring, seen } = desk();
    for (let round = 0; round < 2; round++) {
      ring();
      ring(); // The brass can be struck again. It is still one call.
      pass(1600);
      assert.equal(call.phase, 'live');
      pass(27000);
      assert.equal(call.phase, 'ended');
      assert.deepEqual(seen.card, {
        reason: 'Chipped tooth',
        when: 'Tomorrow, 9:40 AM',
        provider: 'Dr. Okafor',
        patient: 'Maya Reyes',
        status: 'Booked',
      });
      assert.equal(seen.captions.length, script.filter((m) => m.say).length);
      assert.equal(seen.log.at(-1), 'Audit entry written');
      assert.equal(seen.byVisitor.at(-1), false);
    }
    assert.equal(seen.phases.length, 6);
  }));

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
