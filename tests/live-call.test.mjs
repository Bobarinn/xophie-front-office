import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
import { TokenVerifier } from 'livekit-server-sdk';
import { liveCall, loudness, readUpdate } from '../src/live-call.ts';
import { ring } from '../server/ring.ts';

const page = 'https://office.example';
const settings = { LIVEKIT_URL: 'wss://calls.example', LIVEKIT_API_KEY: 'key', LIVEKIT_API_SECRET: 'a'.repeat(40) };
const quiet = async () => ({ month_seconds: 0, day_seconds: 0, in_progress: 0 });
const press = (origin = page, method = 'POST') =>
  new Request(page + '/api/ring', { method, headers: { host: 'office.example', ...(origin && { origin }) } });

test('a pass opens one new room for a microphone and nothing else', async () => {
  const passes = [];
  for (let i = 0; i < 2; i++) {
    const answer = await ring(press(), settings, quiet);
    assert.equal(answer.status, 200);
    assert.equal(answer.headers.get('cache-control'), 'no-store');
    const { url, token } = await answer.json();
    assert.equal(url, settings.LIVEKIT_URL);
    passes.push(await new TokenVerifier('key', settings.LIVEKIT_API_SECRET).verify(token));
  }
  const [{ video, roomConfig, exp, nbf }, second] = passes;
  assert.match(video.room, /^front-office-[0-9a-f-]{36}$/);
  assert.notEqual(video.room, second.video.room);
  assert.deepEqual(video.canPublishSources, ['microphone']);
  assert.equal(video.canPublishData, false);
  for (const power of ['roomAdmin', 'roomCreate', 'roomList', 'roomRecord']) assert.ok(!video[power], power);
  assert.ok(exp - nbf <= 120);
  assert.equal(roomConfig.agents.length, 1);
  assert.equal(JSON.parse(roomConfig.agents[0].metadata).agent_id, 'front-office');
});

test('only the office page can ask, and only with POST', async () => {
  assert.equal((await ring(press('https://elsewhere.example'), settings, quiet)).status, 403);
  assert.equal((await ring(press(''), settings, quiet)).status, 403);
  assert.equal((await ring(press('null'), settings, quiet)).status, 403);
  assert.equal((await ring(press(page, 'GET'), settings, quiet)).status, 405);
});

test('no pass once the free minutes are used, the lines are full or the count is unknown', async () => {
  const errors = mock.method(console, 'error', () => {});
  const ask = async (usage) => (await ring(press(), settings, usage)).json();
  assert.deepEqual(await ask(async () => ({ ...(await quiet()), month_seconds: 2700 })), { reason: 'minutes' });
  assert.deepEqual(await ask(async () => ({ ...(await quiet()), day_seconds: 900 })), { reason: 'minutes' });
  assert.deepEqual(await ask(async () => ({ ...(await quiet()), in_progress: 3 })), { reason: 'busy' });
  assert.deepEqual(await ask(async () => Promise.reject(Error('asleep'))), { reason: 'unavailable' });
  assert.deepEqual(await (await ring(press(), {}, quiet)).json(), { reason: 'unavailable' });
  errors.mock.restore();
});

test('updates from the agent are read, and anything else is ignored', () => {
  assert.deepEqual(readUpdate('{"log":["Appointment booked"],"card":{"status":"Booked","patient":"Sam"}}'), {
    log: ['Appointment booked'],
    card: { patient: 'Sam', status: 'Booked' },
  });
  assert.deepEqual(readUpdate('{"log":[1,"a"],"card":{"status":{},"extra":"x"}}'), { log: ['a'], card: {} });
  assert.deepEqual(readUpdate('{"log":[]}'), { log: [], card: {} });
  assert.deepEqual(readUpdate('null'), { log: [], card: {} });
  assert.deepEqual(readUpdate('not json'), {});
});

test('the lamp follows the voice from dark to full', () => {
  const tone = (size) => Float32Array.from({ length: 1024 }, (_, i) => size * Math.sin(i / 5));
  assert.equal(loudness(new Float32Array(1024)), 0);
  assert.ok(loudness(tone(0.1)) > 0.3 && loudness(tone(0.1)) < 0.5);
  assert.equal(loudness(tone(1)), 1);
});

const desk = () => {
  const said = [];
  const office = Object.fromEntries(
    ['setVoiceLevel', 'pushCaption', 'pushLogEntry', 'setAppointment', 'setPhase'].map((name) => [
      name,
      (...given) => said.push([name, ...given]),
    ]),
  );
  return { office, said };
};
const withMicrophone = (getUserMedia) =>
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });

test('without a microphone the sample call plays, and the log says why', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  withMicrophone(async () => Promise.reject(Error('denied')));
  const { office, said } = desk(),
    line = new AbortController();
  await liveCall()(office, line.signal);
  assert.deepEqual(said, [['pushLogEntry', 'No microphone, so this is a sample call']]);
  t.mock.timers.tick(1600);
  assert.ok(said.some(([name, phase]) => name === 'setPhase' && phase === 'live'));
  line.abort();
});

test('with no minutes left the microphone is let go and the sample call plays', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const track = { stop: t.mock.fn() };
  withMicrophone(async () => ({ getAudioTracks: () => [track] }));
  t.mock.method(globalThis, 'fetch', async () => Response.json({ reason: 'minutes' }, { status: 503 }));
  const { office, said } = desk(),
    line = new AbortController();
  await liveCall()(office, line.signal);
  assert.equal(track.stop.mock.callCount(), 1);
  assert.deepEqual(said, [['pushLogEntry', 'The free minutes are used up, so this is a sample call']]);
  line.abort();
});

test('hanging up while the browser still asks for the microphone leaves nothing running', async (t) => {
  const track = { stop: t.mock.fn() },
    asked = t.mock.method(globalThis, 'fetch', async () => Response.json({}));
  let allow;
  withMicrophone(() => new Promise((done) => (allow = done)));
  const { office, said } = desk(),
    line = new AbortController();
  const call = liveCall()(office, line.signal);
  line.abort();
  allow({ getAudioTracks: () => [track] });
  await call;
  assert.equal(track.stop.mock.callCount(), 1);
  assert.equal(asked.mock.callCount(), 0);
  assert.deepEqual(said, []);
});

test('a visitor who never answers about the microphone gets the sample call', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const track = { stop: t.mock.fn() };
  let allow;
  withMicrophone(() => new Promise((done) => (allow = done)));
  const { office, said } = desk(),
    line = new AbortController();
  const call = liveCall()(office, line.signal);
  t.mock.timers.tick(30000);
  assert.deepEqual(said, [['pushLogEntry', 'No microphone, so this is a sample call']]);
  allow({ getAudioTracks: () => [track] });
  await call;
  assert.equal(track.stop.mock.callCount(), 1);
  line.abort();
});
