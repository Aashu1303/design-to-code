import { readFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { URL } from 'node:url';

const file = new URL('./package.json', import.meta.url);
const original = await readFile(file, 'utf8');
const manifest = JSON.parse(original);
manifest.name = 'dac-vscode';
await writeFile(file, `${JSON.stringify(manifest, null, 2)}\n`);
try {
  await new Promise((resolve, reject) => {
    const child = spawn('pnpm', ['build'], { stdio: 'inherit' });
    child.on('error', reject);
    child.on('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`build exited ${code}`)),
    );
  });
  await new Promise((resolve, reject) => {
    const child = spawn(
      './node_modules/.bin/vsce',
      ['package', '--no-dependencies'],
      { stdio: 'inherit' },
    );
    child.on('error', reject);
    child.on('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`vsce exited ${code}`)),
    );
  });
} finally {
  await writeFile(file, original);
}
