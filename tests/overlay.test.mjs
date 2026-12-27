import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isOpen, officeHours } from '../src/hours.ts';
import { lettering, luminance, spread } from '../src/overlay/lettering.ts';
import { continues, duration, logClock, tail, wallClock } from '../src/overlay/words.ts';

const at = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

test('the office opens on weekdays and closes on time', () => {
  const friday = '2026-03-20',
    saturday = '2026-03-21';
  assert.equal(isOpen(officeHours, friday, at('07:59')), false);
  assert.equal(isOpen(officeHours, friday, at('08:00')), true);
  assert.equal(isOpen(officeHours, friday, at('16:59')), true);
  assert.equal(isOpen(officeHours, friday, at('17:00')), false);
  assert.equal(isOpen(officeHours, saturday, at('10:00')), false);
});

test('hours can be changed, and can run past midnight', () => {
  const late = { fri: ['18:00', '02:00'], sun: null };
  assert.equal(isOpen(late, '2026-03-20', at('17:59')), false);
  assert.equal(isOpen(late, '2026-03-20', at('23:30')), true);
  assert.equal(isOpen(late, '2026-03-21', at('01:59')), true);
  assert.equal(isOpen(late, '2026-03-21', at('02:00')), false);
  assert.equal(isOpen(late, '2026-03-22', at('12:00')), false);
  assert.throws(() => isOpen({ fri: ['8am', '17:00'] }, '2026-03-20', 600), RangeError);
});

test('clocks read as people write them', () => {
  assert.equal(wallClock(0), '12:00 AM');
  assert.equal(wallClock(at('12:30')), '12:30 PM');
  assert.equal(wallClock(at('19:42') + 0.99), '7:42 PM');
  assert.equal(logClock(at('09:00') + 14.6 / 60), '9:00:14');
  assert.equal(logClock(1440 + 1), '12:01:00');
  assert.equal(duration(27040), '0:27');
  assert.equal(duration(61000), '1:01');
});

test('a long answer keeps the words being spoken now', () => {
  const short = 'Good. Dr. Okafor has an opening tomorrow at 9:40.';
  assert.equal(tail(short), short);
  const long = Array.from({ length: 12 }, (_, i) => `This is sentence number ${i}.`).join(' ');
  assert.ok(tail(long).length <= 170);
  assert.ok(tail(long).startsWith('This is') && tail(long).endsWith('number 11.'));
  const breathless = 'and then '.repeat(60).trim();
  assert.ok(tail(breathless).startsWith('… ') && tail(breathless).length <= 172);
});

test('a growing sentence is one turn and a new one is not', () => {
  assert.ok(continues('Hi, I chipped', 'Hi, I chipped a tooth at dinner.'));
  assert.ok(continues('Hi I chipped a tooth', 'Hi, I chipped a tooth. Can someone see me?'));
  assert.ok(!continues('Just a rough edge.', 'Yes, please. It’s Maya Reyes.'));
  assert.ok(!continues('', 'Hello.'));
});

test('the lettering changes once as the wall gets dark', () => {
  const run = (from, to, tone) => {
    let changes = 0;
    for (let i = 0; i <= 200; i++) {
      // A wall is never even, and film grain makes each reading differ.
      const light = from + ((to - from) * i) / 200 + 0.006 * Math.sin(i * 2.3);
      const next = lettering(light * 0.8, light * 1.1, tone).tone;
      if (tone && next !== tone) changes++;
      tone = next;
    }
    return [tone, changes];
  };
  assert.deepEqual(run(0.6, 0.03), ['pale', 1]);
  assert.deepEqual(run(0.03, 0.6), ['ink', 1]);
  assert.equal(lettering(0.5, 0.6).lift, 0);
  assert.equal(lettering(0.01, 0.03).lift, 0);
  assert.ok(lettering(0.16, 0.2).lift > 0.7);
});

test('the wall is read by its darkest and lightest parts', () => {
  assert.equal(luminance(255, 255, 255).toFixed(3), '1.000');
  const pixels = new Uint8ClampedArray(400).fill(255);
  pixels.fill(0, 0, 80);
  const { dark, light } = spread(pixels);
  assert.ok(dark < 0.01 && light > 0.99);
});

test('a doctor keeps their title when a long answer is trimmed', () => {
  const said =
    'Yes, we can do that for you here. On Wednesday the 30th of December in the morning I have an opening with ' +
    'Dr. Lindqvist for a whitening consultation at 8 AM. Would you like that time, or should I check for another?';
  assert.equal(tail(said), 'Would you like that time, or should I check for another?');
  assert.equal(tail('First one here. Ask Dr. Okafor about it. Is that all right?', 48), 'Ask Dr. Okafor about it. Is that all right?');
});
