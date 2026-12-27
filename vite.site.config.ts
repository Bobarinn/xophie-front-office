import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { defineConfig } from 'vite';

// `npm run site` builds the office for the website and puts it there: the page
// in public/office, and the code that starts a call in lib/office-ring.ts.
const site = resolve(process.env.XOPHIE_SITE ?? '../xophie-agent-frontend');
if (!existsSync(join(site, 'next.config.ts'))) throw Error('The website is not at ' + site);

export default defineConfig({
  base: '/office/',
  publicDir: false,
  build: {
    outDir: join(site, 'public/office'),
    emptyOutDir: true,
    chunkSizeWarningLimit: 1000,
    rolldownOptions: {
      input: { office: 'src/visitor.ts' },
      preserveEntrySignatures: 'strict',
      output: {
        // The website asks for these two by name. The rest can be kept for good.
        entryFileNames: '[name].js',
        assetFileNames: ({ names }) => (names.includes('office.css') ? 'office.css' : 'assets/[name]-[hash][extname]'),
      },
    },
  },
  plugins: [
    {
      name: 'ring-for-the-website',
      async closeBundle() {
        const note = '// Copied from xophie-front-office/server/ring.ts by `npm run site`. Change it there.\n';
        await mkdir(join(site, 'lib'), { recursive: true });
        await writeFile(join(site, 'lib/office-ring.ts'), note + (await readFile('server/ring.ts', 'utf8')));
      },
    },
  ],
});
