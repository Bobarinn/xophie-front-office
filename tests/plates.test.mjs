import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { sight, standing } from '../src/framing.ts';
import { crop, hours, nearest, plates } from '../src/plates.ts';
import { bell, counter } from '../src/plan.ts';
import walls from '../src/posters/walls.json' with { type: 'json' };

const place = { date: '2026-03-20', latitude: 32, longitude: -78.5, utcOffset: -5 };
const minutes = (name) => Number(name.slice(0, 2)) * 60 + Number(name.slice(2));

test('there is a picture and a wall colour for every hour in both shapes', () => {
  for (const hour of hours) {
    assert.match(walls[hour], /^#[0-9a-f]{6}$/);
    for (const shape of Object.keys(plates))
      assert.ok(existsSync(new URL(`../src/posters/${shape}-${hour}.webp`, import.meta.url)), shape + hour);
  }
});

test('the still picture covers every screen', () => {
  for (const [w, h] of [[320, 480], [390, 844], [430, 932], [568, 320], [768, 1024], [844, 390], [1440, 900], [2560, 1080], [3440, 1440], [2560, 1600]])
    for (const raise of [0, 0.1, 0.2, 0.26]) {
      const plate = plates[w / h < 0.9 ? 'tall' : 'wide'];
      const { left, top, scale } = crop(w, h, raise, plate);
      const slack = 0.6; // half a pixel
      assert.ok(left <= slack && top <= slack, `${w}x${h} at ${raise}: ${left} ${top}`);
      assert.ok(left + plate.width * scale >= w - slack, `${w}x${h} at ${raise}, right`);
      assert.ok(top + plate.height * scale >= h - slack, `${w}x${h} at ${raise}, bottom`);
    }
});

test('the bell in the still picture is where the room will draw it', () => {
  const at = [bell[0], counter.height, bell[1]];
  for (const [w, h, raise] of [[390, 844, 0.1], [1440, 900, 0], [1920, 1200, 0], [844, 390, 0]]) {
    const plate = plates[w / h < 0.9 ? 'tall' : 'wide'];
    const { left, top, scale } = crop(w, h, raise, plate);
    const inPlate = sight(plate.width, plate.height, plate.view)(at),
      inRoom = sight(w, h, { ...standing, raise })(at);
    const apart = Math.hypot(left + inPlate.x * scale - inRoom.x, top + inPlate.y * scale - inRoom.y);
    assert.ok(apart < 10, `${w}x${h}: ${apart.toFixed(1)} px`);
  }
});

test('the picture follows the sun and not the clock on the wall', () => {
  for (const hour of hours) assert.equal(nearest(place, minutes(hour)), hour);
  assert.equal(nearest(place, 2 * 60), '2300');
  // Dallas in December: dark at half past six, though in March it is dusk.
  const winter = { date: '2026-12-27', latitude: 32.8, longitude: -96.8, utcOffset: -6 };
  assert.equal(nearest(winter, 19 * 60 + 30), '2300');
  assert.ok(['1730', '1830'].includes(nearest(winter, 17 * 60 + 10)));
});
