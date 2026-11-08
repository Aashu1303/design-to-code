import { resolve } from 'node:path';

import { readProject } from '@dac/cli/files';
import { compile } from '@dac/compiler';
import type { ir } from '@dac/compiler';
import type { LiveState } from './live.js';

const root = resolve(import.meta.dirname, '../../../fixtures/listing');

// The listing fixture compiled the way the dev server does.
export function listing(): LiveState {
  const { project, diagnostics } = compile(readProject(root));
  return { project, diagnostics, stale: false, compiledAt: 0 };
}

export const listingProject: ir.Project = listing().project!;

const rasoiRoot = resolve(import.meta.dirname, '../../../examples/rasoi');

export function rasoi(): LiveState {
  const { project, diagnostics } = compile(readProject(rasoiRoot));
  return { project, diagnostics, stale: false, compiledAt: 0 };
}
