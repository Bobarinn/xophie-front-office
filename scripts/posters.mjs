// Makes the still pictures in src/posters from the room itself. Run it again
// after anything in the room or its light has changed.
//
//   npm run dev                  in another terminal
//   node scripts/posters.mjs
import { writeFileSync } from 'node:fs';
import { bareWall, hours, plates } from '../src/plates.ts';
import { open, wait } from './browser.mjs';

const folder = new URL('../src/posters/', import.meta.url);
const { page, run, until, close } = await open(1280, 800);
const walls = {};
const files = [];
try {
  await page('Page.navigate', { url: 'http://127.0.0.1:5193/?review=1&sample=1&quality=full' });
  await wait(300);
  await until("document.querySelector('.xo')?.dataset.ready && !!window.study");
  await run('study.room.held = true; 0');
  for (const hour of hours)
    for (const [shape, plate] of Object.entries(plates)) {
      const minutes = Number(hour.slice(0, 2)) * 60 + Number(hour.slice(2));
      const wall = bareWall(plate);
      // Drawn at twice the size and without grain, which would only make the
      // file larger. The room adds its own when it takes over.
      const { data, colour } = await run(`(() => {
        const { width: w, height: h, view } = ${JSON.stringify(plate)};
        const { room } = study;
        room.lens.look.grain.value = 0;
        room.render(${minutes}, w * 2, h * 2, new Date(), { ...neutral, view });
        room.lens.finish(0, 2);
        const proof = Object.assign(document.createElement('canvas'), { width: w, height: h });
        const paper = proof.getContext('2d', { alpha: false });
        paper.imageSmoothingQuality = 'high';
        paper.drawImage(room.canvas, 0, 0, w, h);
        const dot = document.createElement('canvas').getContext('2d');
        dot.imageSmoothingQuality = 'high';
        dot.drawImage(proof, ${wall.x}, ${wall.y}, ${wall.w}, ${wall.h}, 0, 0, 1, 1);
        const [r, g, b] = dot.getImageData(0, 0, 1, 1).data;
        return {
          data: proof.toDataURL('image/webp', 0.8),
          colour: '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join(''),
        };
      })()`);
      const file = Buffer.from(data.slice(data.indexOf(',') + 1), 'base64');
      files.push([`${shape}-${hour}.webp`, file]);
      if (shape === 'wide') walls[hour] = colour;
      console.log(shape, hour, (file.length / 1024).toFixed(0) + ' kB', shape === 'wide' ? colour : '');
    }
  // Saved together, because the development server reloads the page when they change.
  for (const [name, file] of files) writeFileSync(new URL(name, folder), file);
  writeFileSync(new URL('walls.json', folder), JSON.stringify(walls, null, 2) + '\n');
} finally {
  await close();
}
process.exit();
