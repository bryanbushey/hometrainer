/** Facts about where Hometrainer keeps its data, plus warnings for common Windows pitfalls. */
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Folders synced by OneDrive, Dropbox, Google Drive or iCloud can lock or
 * roll back the SQLite file while Hometrainer writes to it.
 */
export function syncedFolderWarning(dir: string, env: NodeJS.ProcessEnv = process.env): string | undefined {
  const norm = (p: string) => path.resolve(p).toLowerCase().replace(/\\/g, '/');
  const target = norm(dir);
  const roots = [env.OneDrive, env.OneDriveConsumer, env.OneDriveCommercial].filter((p): p is string => !!p);
  if (roots.some((r) => target === norm(r) || target.startsWith(`${norm(r)}/`)) || /\/onedrive( - [^/]+)?\//.test(`${target}/`)) {
    return 'Your data folder is inside OneDrive. OneDrive can lock or roll back the database while it syncs. Move Hometrainer to a folder like C:\\Hometrainer, or set DATA_DIR in .env to a folder outside OneDrive.';
  }
  if (/\/(dropbox|google drive|icloud ?drive|icloud~?[^/]*)\//.test(`${target}/`)) {
    return 'Your data folder is inside a cloud-synced folder. Syncing can corrupt the database while Hometrainer writes to it. Set DATA_DIR in .env to a local folder.';
  }
  return undefined;
}

export async function fileSize(file: string): Promise<number | undefined> {
  try {
    return (await fs.stat(file)).size;
  } catch {
    return undefined;
  }
}

export function nodeVersionWarning(version = process.versions.node): string | undefined {
  const [maj, min] = version.split('.').map(Number);
  if (maj < 22 || (maj === 22 && min < 13)) {
    return `Node.js ${version} is too old. Hometrainer needs Node.js 22.13 or newer. Run scripts\\setup.bat again to update it.`;
  }
  return undefined;
}

export function platformLabel(): string {
  return `${os.type()} ${os.release()} (${process.arch})`;
}
