import { spawn } from 'node:child_process';

const server = spawn(process.execPath, ['server/index.js'], { stdio: 'inherit' });
const client = spawn(
  process.platform === 'win32' ? 'npx.cmd' : 'npx',
  ['vite'],
  { stdio: 'inherit', shell: process.platform === 'win32' }
);

function shutdown() {
  server.kill();
  client.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
server.on('exit', (code) => {
  if (code && code !== 0) shutdown();
});
client.on('exit', (code) => {
  if (code && code !== 0) shutdown();
});
