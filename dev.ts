/**
 * Runs the API server and the Vite dev server together.
 * Usage: bun run dev
 *   API  -> http://127.0.0.1:3001
 *   Web  -> http://127.0.0.1:5173 (proxies /api to the API server)
 */
import { resolve } from 'node:path';

const bun = process.execPath;
const viteBin = resolve('node_modules/vite/bin/vite.js');

const apiPort = process.env.API_PORT ?? '3001';

const api = Bun.spawn([bun, '--watch', 'server/index.ts'], {
  stdout: 'inherit',
  stderr: 'inherit',
  env: { ...process.env, PORT: apiPort },
});

const web = Bun.spawn([bun, viteBin], {
  stdout: 'inherit',
  stderr: 'inherit',
});

const stop = () => {
  try {
    api.kill();
    web.kill();
  } catch {
    /* ignore */
  }
  process.exit(0);
};

process.on('SIGINT', stop);
process.on('SIGTERM', stop);

await Promise.all([api.exited, web.exited]);
