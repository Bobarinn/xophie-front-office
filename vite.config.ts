import { defineConfig, loadEnv } from 'vite';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ring } from './server/ring.ts';

// Local review only. Save the bare room, without the words, at the reference
// aspect ratio. scripts/frames.mjs photographs the whole page.
// No export route is shipped in the production build.
export default defineConfig({
  server: { host: '127.0.0.1', port: 5193, strictPort: true, watch: { ignored: ['**/renders/**'] } },
  plugins: [
    {
      // Starts real calls, using the settings in .env.local. On Vercel api/ring.ts does this.
      name: 'local-ring',
      configureServer(server) {
        const settings = { ...process.env, ...loadEnv(server.config.mode, process.cwd(), '') };
        server.middlewares.use('/api/ring', async (req, res) => {
          const request = new Request('http://' + req.headers.host + '/api/ring', {
            method: req.method,
            headers: { origin: req.headers.origin ?? '', host: req.headers.host ?? '' },
          });
          const answer = await ring(request, settings);
          res.writeHead(answer.status, Object.fromEntries(answer.headers)).end(await answer.text());
        });
      },
    },
    {
      name: 'local-frame-review',
      configureServer(server) {
        if (process.env.XOPHIE_REVIEW !== '1') return;
        server.middlewares.use('/save-study', async (req, res) => {
          const name = req.url?.match(/^\/((?:live-)?(?:0630|0900|1230|1730|1930|2300)|motion-\d{3})\.jpg$/)?.[1];
          if (
            !name ||
            req.method !== 'POST' ||
            req.headers.origin !== 'http://127.0.0.1:5193' ||
            req.headers['content-type'] !== 'image/jpeg' ||
            req.headers['x-study'] !== '1'
          ) {
            res.writeHead(403).end();
            return;
          }
          let count = 0;
          const parts: Buffer[] = [];
          for await (const part of req) {
            count += part.length;
            if (count > 6000000) {
              res.writeHead(413).end();
              return;
            }
            parts.push(part);
          }
          const file = Buffer.concat(parts);
          if (file[0] !== 255 || file[1] !== 216) {
            res.writeHead(400).end();
            return;
          }
          const out = join(process.cwd(), 'renders', 'room');
          await mkdir(out, { recursive: true });
          await writeFile(join(out, name + '.jpg'), file);
          res.writeHead(201).end();
        });
      },
    },
  ],
});
