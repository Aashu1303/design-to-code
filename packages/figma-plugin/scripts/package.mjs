import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
execFileSync('node', ['build.mjs'], { stdio: 'inherit' });
mkdirSync('../../dist', { recursive: true });
const output = resolve(`../../dist/dac-figma-plugin-${version}.zip`);
rmSync(output, { force: true });
execFileSync('zip', ['-r', output, '.'], {
  cwd: 'dist/plugin',
  stdio: 'inherit',
});
