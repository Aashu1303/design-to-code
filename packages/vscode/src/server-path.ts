import { join, isAbsolute, resolve } from 'node:path';

export interface ServerResolution {
  command: string;
  args: string[];
  label: string;
}

export function resolveServer(
  configured: string,
  folders: readonly string[],
  exists: (path: string) => boolean,
  nodePath = process.execPath,
  bundled = '',
): ServerResolution {
  const workspaceServer = folders
    .map((folder) => join(folder, 'packages', 'lsp', 'bin', 'dac-lsp.mjs'))
    .find(exists);
  const raw = configured
    ? isAbsolute(configured)
      ? configured
      : resolve(folders[0] ?? process.cwd(), configured)
    : (workspaceServer ?? (bundled && exists(bundled) ? bundled : 'dac-lsp'));
  const isScript = /\.(?:mjs|js)$/.test(raw);
  return {
    command: isScript ? nodePath : raw,
    args: isScript ? [raw, '--stdio'] : ['--stdio'],
    label: raw === bundled ? 'bundled language server' : raw,
  };
}
