// Forward the managed preview's Vite host/port flags while also running the API.
import { spawn } from 'node:child_process';
const common = { stdio: 'inherit', env: process.env };
const api = spawn(process.execPath, ['--env-file-if-exists=.env', 'server.mjs'], common);
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--configLoader', 'runner', ...process.argv.slice(2)], common);
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  api.kill('SIGTERM'); vite.kill('SIGTERM');
  process.exitCode = code;
}
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => stop());
for (const child of [api, vite]) { child.on('error', (error) => { console.error(error.message); stop(1); }); child.on('exit', (code) => stop(code ?? 0)); }
