// Photographs the page as a visitor sees it, words included. At each hour it
// takes the idle page, rings the bell, lets the sample call play through to
// the booking and takes a second frame.
//
//   npm run dev                                     in another terminal
//   node scripts/frames.mjs renders/step-07         1920 × 1200, all six hours
//   node scripts/frames.mjs renders/step-07 390x844 17:30 19:30
//
// It needs Chrome, uses a throwaway profile, and shrinks the frames with sips,
// which comes with macOS. CHROME can name another Chromium.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [folder, size = '1920x1200', ...asked] = process.argv.slice(2);
if (!folder) throw Error('Name a folder for the frames');
const [width, height] = size.split('x').map(Number);
const phone = width < 600;
const hours = asked.length ? asked : ['06:30', '09:00', '12:30', '17:30', '19:30', '23:00'];
const place = 'date=2026-03-20&lat=32&lon=-78.5&tz=-5';
const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
mkdirSync(folder, { recursive: true });

async function open() {
  const profile = mkdtempSync(join(tmpdir(), 'xophie-frames-'));
  const child = spawn(
    chrome,
    ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run',
      '--enable-unsafe-webgpu', '--disable-background-networking', '--mute-audio', '--hide-scrollbars', 'about:blank'],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );
  const url = await new Promise((done, fail) => {
    let text = '';
    child.on('error', fail);
    child.stderr.on('data', (data) => {
      text += data;
      const found = text.match(/ws:\/\/\S+/);
      if (found) done(found[0]);
    });
    setTimeout(() => fail(Error('Chrome did not start')), 20000).unref();
  });
  const socket = new WebSocket(url);
  await new Promise((done) => (socket.onopen = done));
  const waiting = new Map();
  let id = 0;
  socket.onmessage = ({ data }) => {
    const { id: at, result, error } = JSON.parse(data);
    if (!waiting.has(at)) return;
    const [done, fail] = waiting.get(at);
    waiting.delete(at);
    if (error) fail(Error(error.message));
    else done(result);
  };
  const send = (method, params = {}, sessionId) =>
    new Promise((done, fail) => {
      waiting.set(++id, [done, fail]);
      socket.send(JSON.stringify({ id, method, params, sessionId }));
      setTimeout(() => fail(Error(method + ' got no answer')), 20000).unref();
    });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const page = (method, params) => send(method, params, sessionId);
  await page('Page.enable');
  await page('Emulation.setFocusEmulationEnabled', { enabled: true });
  await page('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: phone });
  const run = async (expression) => {
    const { result, exceptionDetails } = await page('Runtime.evaluate', { expression, returnByValue: true });
    if (exceptionDetails) throw Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  return {
    page,
    run,
    async until(expression, limit = 30000) {
      for (const start = Date.now(); Date.now() - start < limit; await wait(80))
        if (await run(expression).catch(() => false)) return;
      throw Error('Gave up waiting for ' + expression);
    },
    async close() {
      socket.close();
      const gone = new Promise((done) => child.once('exit', done));
      child.kill();
      await Promise.race([gone, wait(3000)]);
      child.kill('SIGKILL');
      rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    },
  };
}

async function shoot(times) {
  const { page, run, until, close } = await open();
  const save = async (name) => {
    // Chrome stalls on a PNG of this size.
    const { data } = await page('Page.captureScreenshot', { format: 'jpeg', quality: 98 });
    const file = join(folder, (phone ? 'phone-' : '') + name + '.jpg');
    writeFileSync(file, Buffer.from(data, 'base64'));
    // Phones keep both pixels of a retina screen.
    const fit = phone ? [] : ['--resampleWidth', String(width)];
    execFileSync('sips', ['-s', 'formatOptions', '92', ...fit, file], { stdio: 'ignore' });
  };
  try {
    for (const time of times) {
      const name = time.replace(':', '');
      await page('Page.navigate', { url: `http://127.0.0.1:5193/?review=1&sample=1&time=${time}&${place}` });
      await wait(300);
      await until("document.querySelector('.xo')?.dataset.ready && !!window.study");
      // Hide the review tools, and hold full resolution while several run at once.
      await run(`document.querySelector('.study').hidden = true;
        Object.defineProperty(study.room.tempo, 'scale', { get: () => 1 }); 0`);
      await wait(1500);
      await save(name);
      await run("document.querySelector('.xo-bell').click()");
      await until("document.querySelector('.xo-stamp').textContent === 'Booked'");
      await wait(1700);
      await save('live-' + name);
      console.log(time, await run("document.querySelector('.xo-log li:last-child').innerText.replace('\\n', ' ')"));
    }
  } finally {
    await close();
  }
}

// Three windows at a time. More would fight over the graphics chip.
const groups = [[], [], []];
hours.forEach((time, i) => groups[i % 3].push(time));
await Promise.all(groups.filter((group) => group.length).map(shoot));
// Node can keep waiting on a connection to a window that has closed.
process.exit();
