import assert from 'node:assert/strict';
import test from 'node:test';
import { bounceSolver, measureRoom } from '../src/bounce.ts';
import { atOnce, inSlices } from '../src/slices.ts';

function* count(to, busy = 0) {
  let sum = 0;
  for (let i = 1; i <= to; i++) {
    for (const from = performance.now(); performance.now() - from < busy; );
    sum += i;
    yield;
  }
  return sum;
}

test('work gives the same answer in one go and in slices', async () => {
  assert.equal(atOnce(count(100)), 5050);
  assert.equal(await inSlices(count(100)), 5050);
  assert.deepEqual(JSON.stringify(await inSlices(measureRoom())), JSON.stringify(bounceSolver()));
});

test('other work gets a turn between slices', async () => {
  let turns = 0;
  const other = setInterval(() => turns++, 0);
  await inSlices(count(30, 2), undefined, 4);
  clearInterval(other);
  assert.ok(turns >= 3, `${turns} turns`);
});

test('leaving the page stops the work', async () => {
  const leave = new AbortController();
  let reached = 0;
  function* work() {
    for (; reached < 1e6; reached++) {
      if (reached === 5) leave.abort();
      yield;
    }
  }
  await assert.rejects(inSlices(work(), leave.signal), { name: 'AbortError' });
  assert.equal(reached, 5);
});
