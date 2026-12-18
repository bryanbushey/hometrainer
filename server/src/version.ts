import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from './config.js';

function readVersion(): string {
  try {
    return (JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8')) as { version?: string }).version ?? '0.0.0';
  } catch {
    return '0.0.0';
  }
}

export const appVersion = readVersion();
