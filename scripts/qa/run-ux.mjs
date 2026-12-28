import { spawn } from 'node:child_process';
import { preview } from 'vite';

const server = process.env.CURA_BASE_URL ? null : await preview({
  configFile: false,
  preview: { host: '127.0.0.1', port: 0, open: false },
});
try {
  const baseURL = process.env.CURA_BASE_URL ?? server.resolvedUrls.local[0];
  const run = spawn(process.execPath, ['scripts/qa/cura-ux-e2e.mjs'], {
    env: { ...process.env, CURA_BASE_URL: baseURL }, stdio: 'inherit',
  });
  process.exitCode = await new Promise((resolve, reject) => {
    run.once('error', reject);
    run.once('exit', code => resolve(code ?? 1));
  });
} finally {
  await server?.close();
}
