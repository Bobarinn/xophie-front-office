// Photographs the page as a visitor sees it, words included. At each hour it
// takes the idle page, rings the bell, lets the sample call play through to
// the booking and takes a second frame.
//
//   npm run dev                                     in another terminal
//   node scripts/frames.mjs renders/step-10         1920 × 1200, all six hours
//   node scripts/frames.mjs renders/step-10 390x844 17:30 19:30
//
// It needs Chrome, and shrinks the frames with sips,
// which comes with macOS.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { open, wait } from './browser.mjs';

const [folder, size = '1920x1200', ...asked] = process.argv.slice(2);
if (!folder) throw Error('Name a folder for the frames');
const [width, height] = size.split('x').map(Number);
const phone = width < 600;
const hours = asked.length ? asked : ['06:30', '09:00', '12:30', '17:30', '19:30', '23:00'];
const place = 'date=2026-03-20&lat=32&lon=-78.5&tz=-5';
// Several windows at once would make the page choose a lower level.
const level = phone ? '' : '&quality=full';
mkdirSync(folder, { recursive: true });

async function shoot(times) {
  const { page, run, until, close } = await open(width, height, phone);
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
      await page('Page.navigate', { url: `http://127.0.0.1:5193/?review=1&sample=1&time=${time}&${place}${level}` });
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
// If one fails, the others still finish and close.
const failed = (await Promise.allSettled(groups.filter((group) => group.length).map(shoot))).filter((r) => r.reason);
for (const { reason } of failed) console.error(reason.message);
// Node can keep waiting on a connection to a window that has closed.
process.exit(failed.length ? 1 : 0);
