import assert from 'node:assert/strict';
import test from 'node:test';
import {
  solarPosition,
  incidentDirection,
  parseTime,
  clock,
  comparison,
  solarDay,
  hours,
  localMinutes,
} from '../src/sun.ts';

test('minute scrubber round-trips the whole day and rejects malformed overrides', () => {
  for (let i = 0; i < 1440; i++) assert.equal(parseTime(clock(i)), i);
  for (const invalid of ['24:00', '23:60', '12', '08:3', '-1:00', '19:42x', null])
    assert.equal(parseTime(invalid), null);
  assert.equal(parseTime('19:42'), 1182);
});

test('civil date and local overrides', () => {
  const now = new Date(2024, 1, 29, 19, 42, 30);
  assert.equal(localMinutes(now), 1182.5);
  assert.deepEqual(solarDay(new URLSearchParams('review=1'), now, 720), comparison);
  const day = solarDay(new URLSearchParams('lat=23&lon=77.1&tz=5.5'), now, 720);
  assert.deepEqual(day, { date: '2024-02-29', latitude: 23, longitude: 77.1, utcOffset: 5.5 });
  const invalid = solarDay(new URLSearchParams('date=2025-02-29&lat=91&lon=181&tz=17'), now, 720);
  assert.equal(invalid.date, day.date);
  assert.equal(invalid.latitude, 32);
  assert.ok(invalid.longitude >= -180 && invalid.longitude <= 180);
  assert.equal(invalid.utcOffset, -new Date(2024, 1, 29, 12).getTimezoneOffset() / 60);
});

test('the review path rises in the east, culminates in the south and sets to the west', () => {
  const positions = hours.map((t) => solarPosition(comparison, parseTime(t)));
  const [dawn, morning, noon, evening, dusk, night] = positions;
  assert.ok(dawn.elevation > 0 && dawn.elevation < 4 && Math.abs(dawn.azimuth - 90) < 3);
  assert.ok(noon.elevation > 56 && noon.elevation < 59 && Math.abs(noon.azimuth - 180) < 5);
  assert.ok(evening.elevation < 15 && dusk.elevation < 0 && night.elevation < dusk.elevation);
  assert.ok(morning.west < 0 && evening.west > 0);
  assert.ok(incidentDirection(morning, false)[2] < 0 && incidentDirection(evening, false)[2] > 0);
  assert.deepEqual(incidentDirection(evening, true), [evening.south, evening.up, evening.west]);
});

test('season, longitude, time zone and latitude affect the computed sun', () => {
  const sun = (d) => solarPosition({ ...comparison, ...d }, 720);
  assert.ok(sun({ date: '2026-06-21' }).elevation > 79);
  assert.ok(sun({ date: '2026-12-21' }).elevation < 35);
  assert.ok(sun({ date: '2026-06-21', latitude: -32 }).elevation < 35);
  assert.ok(Math.abs(sun({ longitude: comparison.longitude + 15 }).noon - sun({}).noon + 60) < 1e-8);
  assert.ok(Math.abs(sun({ utcOffset: comparison.utcOffset + 1 }).noon - sun({}).noon - 60) < 1e-8);
});

test('finite unit vectors at geographic poles, leap day and year boundaries', () => {
  for (const date of ['2024-02-29', '2026-06-21', '2026-12-31', '2027-01-01']) {
    for (const latitude of [-90, -32, 0, 32, 90])
      for (let m = 0; m < 1440; m += 5) {
        const sun = solarPosition({ ...comparison, latitude, date }, m);
        assert.ok(sun.azimuth >= 0 && sun.azimuth < 360 && Math.abs(sun.elevation) <= 90);
        assert.ok(Math.abs(Math.hypot(...incidentDirection(sun, true)) - 1) < 1e-10);
      }
  }
});
