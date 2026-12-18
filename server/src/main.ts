// Entry point. Keep imports dynamic so the version check runs first.
import './quietWarnings.js';

const [major = 0, minor = 0] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 13)) {
  console.error(`Hometrainer needs Node.js 22.13 or newer (you have ${process.versions.node}). Install the LTS from https://nodejs.org`);
  process.exit(1);
}

const { start } = await import('./server.js');
await start();
