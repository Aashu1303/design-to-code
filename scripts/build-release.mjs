import process from 'node:process';
import { execFileSync } from 'node:child_process';
import { components } from './releases.mjs';
const component = process.argv[2];
if (!components[component]) throw new Error('Unknown component');
const args =
  component === 'zed'
    ? ['package:zed']
    : [
        '--filter',
        component === 'cli' ? 'dac-cli' : `@dac/${component}`,
        'package',
      ];
execFileSync('pnpm', args, { stdio: 'inherit' });
