// A throwaway Chrome without a window, driven over its debugging connection.
// CHROME can name another Chromium.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export const wait = (ms) => new Promise((done) => setTimeout(done, ms));

export async function open(width, height, phone = false) {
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
    const { result, exceptionDetails } = await page('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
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
