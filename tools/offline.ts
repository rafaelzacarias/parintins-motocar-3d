/** Build step for playing without internet: adds the service worker (src/app/sw.ts) and tells it which files make up the game. */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

const WORKER = 'sw.js';
/** Lettering for alphabets the game never writes in, and for browsers too old to keep a copy. */
const UNUSED = /\.woff$|-(latin-ext|vietnamese|devanagari)-[^/]*$/;

const digest = (data: string | Buffer, how: 'hex' | 'base64') => createHash('sha256').update(data).digest(how);

export const offline = (): Plugin => ({
  name: 'offline-copy',
  apply: 'build',
  buildStart() {
    this.emitFile({ type: 'chunk', id: 'src/app/sw.ts', fileName: WORKER });
  },
  // Read back from the disk once everything else is done: the checksums have to match what the server will send.
  writeBundle: {
    order: 'post',
    handler({ dir }, bundle) {
      const files = Object.keys(bundle).filter((f) => f !== WORKER && !UNUSED.test(f)).sort().map((f) => {
        const data = readFileSync(join(dir!, f));
        return [f === 'index.html' ? './' : f, data.length, `sha256-${digest(data, 'base64')}`];
      });
      const copy = JSON.stringify({ version: digest(JSON.stringify(files), 'hex').slice(0, 12), files });
      const path = join(dir!, WORKER);
      writeFileSync(path, readFileSync(path, 'utf8').replace('__COPY__', () => copy));
    },
  },
});
